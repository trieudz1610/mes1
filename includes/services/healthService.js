const fs = require("fs");
const os = require("os");
const path = require("path");
const runtimeLogger = require("../../utils/runtimeLogger");
const {
  getRuntimeRoot,
  normalizeProfileName
} = require("../../config/profile");

function getMainPath(mainPath) {
  return mainPath || global.client?.mainPath || process.cwd();
}

function getProfileName(profileName) {
  return global.client?.profileName || normalizeProfileName(profileName || process.env.BOT_PROFILE);
}

function getRuntimeDirectory(mainPath, profileName) {
  return global.client?.runtimeRoot || process.env.BOT_RUNTIME_ROOT || getRuntimeRoot(getMainPath(mainPath), getProfileName(profileName));
}

function getHealthFilePath(mainPath, options = {}) {
  return path.join(getRuntimeDirectory(mainPath, options.profileName), "health.json");
}

function ensureHealthState() {
  if (!global.client) return {};

  if (!global.client.health) {
    global.client.health = {
      bootStatus: "starting",
      startedAt: new Date().toISOString(),
      database: { status: "unknown", checkedAt: null },
      listener: { status: "stopped", checkedAt: null },
      lastCommand: null,
      lastCommandError: null,
      lastRequestError: null
    };
  }

  return global.client.health;
}

function normalizeError(error) {
  return runtimeLogger.serializeError(error);
}

function formatDuration(totalSeconds) {
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [days ? `${days}d` : "", hours ? `${hours}h` : "", minutes ? `${minutes}m` : "", `${seconds}s`]
    .filter(Boolean)
    .join(" ");
}

function buildSnapshot(extra = {}) {
  const state = ensureHealthState();
  const memoryUsage = process.memoryUsage();
  const uptimeSeconds = Math.floor(process.uptime());
  const threadID = extra.threadID || state.currentThreadID || null;

  return {
    status: state.bootStatus || "starting",
    generatedAt: new Date().toISOString(),
    profile: getProfileName(extra.profileName),
    pid: process.pid,
    parentPid: process.ppid,
    uptimeSeconds,
    uptimeText: formatDuration(uptimeSeconds),
    hostname: os.hostname(),
    memory: {
      rssMB: Number((memoryUsage.rss / 1024 / 1024).toFixed(2)),
      heapUsedMB: Number((memoryUsage.heapUsed / 1024 / 1024).toFixed(2)),
      heapTotalMB: Number((memoryUsage.heapTotal / 1024 / 1024).toFixed(2)),
      externalMB: Number((memoryUsage.external / 1024 / 1024).toFixed(2))
    },
    commandsLoaded: global.client?.commands?.size || 0,
    eventsLoaded: global.client?.events?.size || 0,
    disabledCommands: global.config?.commandDisabled?.length || 0,
    disabledEvents: global.config?.eventDisabled?.length || 0,
    database: state.database,
    listener: state.listener,
    requestQueue: global.client?.requestQueueStats || {
      active: 0,
      queued: 0,
      completed: 0,
      failed: 0,
      retried: 0
    },
    currentThreadID: threadID,
    lastCommand: state.lastCommand,
    lastCommandError: state.lastCommandError,
    lastRequestError: state.lastRequestError,
    currentUserID: state.currentUserID || null,
    version: global.config?.version || null
  };
}

function persistSnapshot(extra = {}) {
  const healthFilePath = getHealthFilePath(null, { profileName: extra.profileName });
  const snapshot = buildSnapshot(extra);

  fs.mkdirSync(path.dirname(healthFilePath), { recursive: true });
  fs.writeFileSync(healthFilePath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");

  return snapshot;
}

function setBootStatus(status, extra = {}) {
  const state = ensureHealthState();
  state.bootStatus = status;
  Object.assign(state, extra);
  return persistSnapshot(extra);
}

function setDatabaseStatus(status, details = {}) {
  const state = ensureHealthState();
  state.database = {
    status,
    checkedAt: new Date().toISOString(),
    ...details
  };

  return persistSnapshot();
}

function setListenerStatus(status, details = {}) {
  const state = ensureHealthState();
  state.listener = {
    status,
    checkedAt: new Date().toISOString(),
    ...details
  };

  return persistSnapshot();
}

function noteCommandExecution(details = {}) {
  const state = ensureHealthState();
  state.currentThreadID = details.threadID || state.currentThreadID || null;
  state.currentUserID = details.senderID || state.currentUserID || null;
  state.lastCommand = {
    ...details,
    executedAt: new Date().toISOString()
  };

  return persistSnapshot({ threadID: details.threadID });
}

function noteCommandError(details = {}) {
  const state = ensureHealthState();
  state.currentThreadID = details.threadID || state.currentThreadID || null;
  state.currentUserID = details.senderID || state.currentUserID || null;
  state.lastCommandError = {
    ...details,
    error: normalizeError(details.error),
    recordedAt: new Date().toISOString()
  };

  return persistSnapshot({ threadID: details.threadID });
}

function noteRequestError(details = {}) {
  const state = ensureHealthState();
  state.lastRequestError = {
    ...details,
    error: normalizeError(details.error),
    recordedAt: new Date().toISOString()
  };

  return persistSnapshot();
}

function readHealthSnapshot(mainPath, options = {}) {
  const healthFilePath = getHealthFilePath(mainPath, options);
  if (!fs.existsSync(healthFilePath)) return null;

  try {
    return JSON.parse(fs.readFileSync(healthFilePath, "utf8"));
  } catch (error) {
    return {
      status: "degraded",
      generatedAt: new Date().toISOString(),
      error: normalizeError(error)
    };
  }
}

module.exports = {
  buildSnapshot,
  ensureHealthState,
  formatDuration,
  getHealthFilePath,
  noteCommandError,
  noteCommandExecution,
  noteRequestError,
  persistSnapshot,
  readHealthSnapshot,
  setBootStatus,
  setDatabaseStatus,
  setListenerStatus
};
