const moment = require("moment-timezone");
const logger = require("../../utils/log");
const { writeJsonFile } = require("../../config/runtime");

const CONFIG_KEY = "botNicknameCountdown";
const TIMEZONE = "Asia/Ho_Chi_Minh";
const DEFAULT_CONFIG = {
  enabled: true,
  label: "HSD",
  totalDays: 30,
  suffix: "ngay",
  template: "{label} {days} {suffix}",
  syncIntervalMinutes: 60,
  startedAt: null
};

function normalizeInteger(value, fallback) {
  const parsedValue = parseInt(value, 10);
  return Number.isInteger(parsedValue) && parsedValue >= 0 ? parsedValue : fallback;
}

function normalizeConfig(input = {}) {
  return {
    enabled: input.enabled !== false,
    label: String(input.label || DEFAULT_CONFIG.label).trim() || DEFAULT_CONFIG.label,
    totalDays: normalizeInteger(input.totalDays, DEFAULT_CONFIG.totalDays),
    suffix: String(input.suffix || DEFAULT_CONFIG.suffix).trim(),
    template: String(input.template || DEFAULT_CONFIG.template).trim() || DEFAULT_CONFIG.template,
    syncIntervalMinutes: Math.max(5, normalizeInteger(input.syncIntervalMinutes, DEFAULT_CONFIG.syncIntervalMinutes)),
    startedAt: input.startedAt ? String(input.startedAt) : null
  };
}

function getCurrentDate() {
  return moment.tz(TIMEZONE);
}

async function ensureConfigPersisted() {
  const currentConfig = normalizeConfig(global.config?.[CONFIG_KEY] || {});
  let changed = false;

  if (!currentConfig.startedAt || !moment(currentConfig.startedAt).isValid()) {
    currentConfig.startedAt = getCurrentDate().toISOString();
    changed = true;
  }

  if (!global.config || typeof global.config !== "object") global.config = {};

  const previousSerialized = JSON.stringify(global.config[CONFIG_KEY] || {});
  const nextSerialized = JSON.stringify(currentConfig);
  if (previousSerialized !== nextSerialized) {
    global.config[CONFIG_KEY] = currentConfig;
    changed = true;
  }

  if (changed && global.client?.configPath) {
    try {
      writeJsonFile(global.client.configPath, global.config);
    } catch (error) {
      logger.writeCrashReport("bot-nickname-config", error, {
        profile: global.client?.profileName || "default"
      });
    }
  }

  return currentConfig;
}

function buildState(config) {
  const now = getCurrentDate();
  const startedAt = moment.tz(config.startedAt, TIMEZONE);
  const validStart = startedAt.isValid() ? startedAt.startOf("day") : now.clone().startOf("day");
  const passedDays = Math.max(0, now.clone().startOf("day").diff(validStart, "days"));
  const remainingDays = Math.max(0, config.totalDays - passedDays);
  const nickname = config.template
    .replace(/\{label\}/g, config.label)
    .replace(/\{days\}/g, String(remainingDays))
    .replace(/\{suffix\}/g, config.suffix)
    .replace(/\s+/g, " ")
    .trim();

  return {
    nickname,
    remainingDays,
    passedDays,
    dayKey: now.format("YYYY-MM-DD"),
    startedAt: validStart.toISOString(),
    totalDays: config.totalDays
  };
}

function getCachedThreadInfo(threadID) {
  return global.data?.threadInfo?.get(String(threadID)) || null;
}

async function getThreadInfo(api, threadID) {
  const cachedInfo = getCachedThreadInfo(threadID);
  if (cachedInfo) return cachedInfo;

  try {
    const threadInfo = await api.getThreadInfo(threadID);
    if (threadInfo && global.data?.threadInfo) {
      global.data.threadInfo.set(String(threadID), threadInfo);
    }
    return threadInfo || null;
  } catch {
    return null;
  }
}

function updateThreadInfoNickname(threadID, botID, nickname) {
  const cachedInfo = getCachedThreadInfo(threadID);
  if (!cachedInfo) return;

  if (!cachedInfo.nicknames || typeof cachedInfo.nicknames !== "object") cachedInfo.nicknames = {};
  cachedInfo.nicknames[String(botID)] = nickname;
  global.data.threadInfo.set(String(threadID), cachedInfo);
}

function changeNicknameAsync(api, nickname, threadID, participantID) {
  return new Promise((resolve, reject) => {
    try {
      api.changeNickname(nickname, threadID, participantID, (error) => {
        if (error) return reject(error);
        resolve(true);
      });
    } catch (error) {
      reject(error);
    }
  });
}

async function persistThreadState(Threads, threadID, state) {
  try {
    const threadRecord = await Threads.getData(threadID);
    const data = threadRecord?.data || {};
    data.botNicknameCountdown = {
      nickname: state.nickname,
      remainingDays: state.remainingDays,
      passedDays: state.passedDays,
      totalDays: state.totalDays,
      startedAt: state.startedAt,
      updatedAt: new Date().toISOString()
    };
    await Threads.setData(threadID, { data });
  } catch (error) {
    logger.writeCrashReport("bot-nickname-thread-state", error, {
      threadID: String(threadID),
      profile: global.client?.profileName || "default"
    });
  }
}

async function getDesiredNickname() {
  const config = await ensureConfigPersisted();
  if (!config.enabled) return null;
  return buildState(config).nickname;
}

async function syncThreadNickname({ api, Threads, threadID, force = false }) {
  const config = await ensureConfigPersisted();
  if (!config.enabled) return false;

  const botID = String(api.getCurrentUserID());
  const state = buildState(config);
  const threadInfo = await getThreadInfo(api, threadID);
  if (!threadInfo || threadInfo.isGroup === false) return false;

  const currentNickname = threadInfo?.nicknames?.[botID] || "";
  if (!force && currentNickname === state.nickname) return false;

  try {
    await changeNicknameAsync(api, state.nickname, threadID, botID);
    updateThreadInfoNickname(threadID, botID, state.nickname);
    await persistThreadState(Threads, threadID, state);
    return true;
  } catch (error) {
    logger.writeCrashReport("bot-nickname-sync", error, {
      threadID: String(threadID),
      nickname: state.nickname,
      profile: global.client?.profileName || "default"
    });
    return false;
  }
}

async function syncAllThreadNicknames({ api, Threads, force = false }) {
  const threadIDs = [...new Set(global.data?.allThreadID || [])].filter(Boolean);
  let updatedCount = 0;

  for (const threadID of threadIDs) {
    const updated = await syncThreadNickname({ api, Threads, threadID, force });
    if (updated) updatedCount += 1;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  return updatedCount;
}

async function start({ api, Threads }) {
  const config = await ensureConfigPersisted();
  if (!config.enabled) return false;

  await syncAllThreadNicknames({ api, Threads, force: true });

  if (global.client?.botNicknameCountdownTicker) {
    clearInterval(global.client.botNicknameCountdownTicker);
  }

  global.client.botNicknameCountdownTicker = setInterval(async () => {
    try {
      await syncAllThreadNicknames({ api, Threads, force: false });
    } catch (error) {
      logger.writeCrashReport("bot-nickname-ticker", error, {
        profile: global.client?.profileName || "default"
      });
    }
  }, config.syncIntervalMinutes * 60 * 1000);

  if (typeof global.client.botNicknameCountdownTicker.unref === "function") {
    global.client.botNicknameCountdownTicker.unref();
  }

  return true;
}

module.exports = {
  buildState,
  ensureConfigPersisted,
  getDesiredNickname,
  start,
  syncAllThreadNicknames,
  syncThreadNickname
};
