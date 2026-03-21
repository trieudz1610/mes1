const axios = require("axios");
const runtimeLogger = require("../../utils/runtimeLogger");

const DEFAULT_TIMEOUT = Number(process.env.BOT_REQUEST_TIMEOUT_MS || 20000);
const DEFAULT_CONCURRENCY = Math.max(1, Number(process.env.BOT_REQUEST_CONCURRENCY || 4));
const DEFAULT_RETRIES = Math.max(0, Number(process.env.BOT_REQUEST_RETRIES || 2));
const DEFAULT_RETRY_DELAY = Math.max(300, Number(process.env.BOT_REQUEST_RETRY_DELAY_MS || 1200));

const RETRYABLE_STATUS_CODES = new Set([408, 425, 429, 500, 502, 503, 504]);
const RETRYABLE_ERROR_CODES = new Set([
  "ECONNABORTED",
  "ECONNRESET",
  "EAI_AGAIN",
  "EPIPE",
  "ETIMEDOUT",
  "ENOTFOUND"
]);

const queueState = {
  concurrency: DEFAULT_CONCURRENCY,
  active: 0,
  pending: [],
  completed: 0,
  failed: 0,
  retried: 0,
  total: 0,
  lastError: null
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getHost(url) {
  try {
    return new URL(url).host;
  } catch {
    return "unknown";
  }
}

function updateGlobalStats() {
  if (!global.client) return;

  global.client.requestQueueStats = {
    active: queueState.active,
    queued: queueState.pending.length,
    completed: queueState.completed,
    failed: queueState.failed,
    retried: queueState.retried,
    total: queueState.total,
    concurrency: queueState.concurrency,
    lastError: queueState.lastError
  };
}

function createHttpError(response) {
  const error = new Error(`Request failed with status code ${response.status}`);
  error.response = response;
  error.code = `HTTP_${response.status}`;
  return error;
}

function shouldRetry(error, attempt, options) {
  if (attempt >= options.retries) return false;

  const status = error.response?.status;
  if (status && options.retryOnStatuses.has(status)) return true;

  const code = String(error.code || "");
  if (code && options.retryOnCodes.has(code)) return true;

  return false;
}

function normalizeOptions(config, options = {}) {
  return {
    label: options.label || config.url || "request",
    service: options.service || "shared",
    retries: options.retries ?? DEFAULT_RETRIES,
    retryDelayMs: options.retryDelayMs ?? DEFAULT_RETRY_DELAY,
    timeout: options.timeout ?? config.timeout ?? DEFAULT_TIMEOUT,
    failOnStatus: options.failOnStatus !== false,
    retryOnStatuses: new Set(options.retryOnStatuses || RETRYABLE_STATUS_CODES),
    retryOnCodes: new Set(options.retryOnCodes || RETRYABLE_ERROR_CODES)
  };
}

async function executeRequest(config, options) {
  let attempt = 0;

  while (attempt <= options.retries) {
    try {
      const response = await axios({
        maxRedirects: 5,
        validateStatus: () => true,
        ...config,
        timeout: options.timeout
      });

      if (options.retryOnStatuses.has(response.status) && attempt < options.retries) {
        queueState.retried += 1;
        attempt += 1;
        await sleep(options.retryDelayMs * attempt);
        continue;
      }

      if (options.failOnStatus && (response.status < 200 || response.status >= 300)) {
        throw createHttpError(response);
      }

      return response;
    } catch (error) {
      if (!shouldRetry(error, attempt, options)) throw error;

      queueState.retried += 1;
      attempt += 1;
      await sleep(options.retryDelayMs * attempt);
    }
  }

  throw new Error(`Request queue exhausted retries for ${options.label}`);
}

function drainQueue() {
  updateGlobalStats();

  while (queueState.active < queueState.concurrency && queueState.pending.length > 0) {
    const job = queueState.pending.shift();
    queueState.active += 1;
    updateGlobalStats();

    executeRequest(job.config, job.options)
      .then((response) => {
        queueState.completed += 1;
        job.resolve(response);
      })
      .catch((error) => {
        queueState.failed += 1;
        queueState.lastError = {
          label: job.options.label,
          host: getHost(job.config.url),
          message: error.message,
          recordedAt: new Date().toISOString()
        };
        runtimeLogger.writeRequestError({
          label: job.options.label,
          service: job.options.service,
          host: getHost(job.config.url),
          error
        });
        try {
          require("./healthService").noteRequestError({
            label: job.options.label,
            service: job.options.service,
            host: getHost(job.config.url),
            error
          });
        } catch {}
        job.reject(error);
      })
      .finally(() => {
        queueState.active -= 1;
        updateGlobalStats();
        setImmediate(drainQueue);
      });
  }
}

function requestResponse(input, options = {}) {
  const config = typeof input === "string" ? { method: "GET", url: input } : { method: "GET", ...input };
  const normalizedOptions = normalizeOptions(config, options);

  queueState.total += 1;
  updateGlobalStats();

  return new Promise((resolve, reject) => {
    queueState.pending.push({
      config,
      options: normalizedOptions,
      resolve,
      reject
    });
    drainQueue();
  });
}

async function requestJson(input, options = {}) {
  const response = await requestResponse(input, options);
  return response.data;
}

async function requestText(input, options = {}) {
  const response = await requestResponse(input, options);
  return typeof response.data === "string" ? response.data : JSON.stringify(response.data);
}

async function requestBuffer(input, options = {}) {
  const response = await requestResponse(
    typeof input === "string" ? { url: input, responseType: "arraybuffer" } : { responseType: "arraybuffer", ...input },
    options
  );
  return response.data;
}

async function requestStream(input, options = {}) {
  return requestResponse(
    typeof input === "string" ? { url: input, responseType: "stream" } : { responseType: "stream", ...input },
    options
  );
}

function getQueueStats() {
  updateGlobalStats();
  return global.client?.requestQueueStats || {
    active: queueState.active,
    queued: queueState.pending.length,
    completed: queueState.completed,
    failed: queueState.failed,
    retried: queueState.retried,
    total: queueState.total,
    concurrency: queueState.concurrency,
    lastError: queueState.lastError
  };
}

module.exports = {
  getQueueStats,
  requestBuffer,
  requestJson,
  requestResponse,
  requestStream,
  requestText
};
