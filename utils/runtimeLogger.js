const fs = require("fs");
const path = require("path");
const moment = require("moment-timezone");
const {
  getProfileRoot,
  getRuntimeRoot,
  normalizeProfileName
} = require("../config/profile");

const DEFAULT_MAX_LINES = 400;

function getMainPath() {
  return global.client?.mainPath || process.cwd();
}

function getProfileName() {
  return global.client?.profileName || normalizeProfileName(process.env.BOT_PROFILE);
}

function getActiveProfileRoot() {
  return global.client?.profileRoot || process.env.BOT_PROFILE_ROOT || getProfileRoot(getMainPath(), getProfileName());
}

function getActiveRuntimeRoot() {
  return global.client?.runtimeRoot || process.env.BOT_RUNTIME_ROOT || getRuntimeRoot(getMainPath(), getProfileName());
}

function getLogRoot() {
  return path.join(getActiveProfileRoot(), "logs");
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function trimLatestLog(filePath, maxLines = DEFAULT_MAX_LINES) {
  if (!fs.existsSync(filePath)) return;

  const rawContent = fs.readFileSync(filePath, "utf8");
  const lines = rawContent.split(/\r?\n/).filter(Boolean);

  if (lines.length <= maxLines) return;

  fs.writeFileSync(filePath, `${lines.slice(-maxLines).join("\n")}\n`, "utf8");
}

function serializeError(error) {
  if (!error) return null;
  if (typeof error === "string") return { message: error };

  return {
    name: error.name,
    message: error.message,
    code: error.code,
    stack: error.stack,
    status: error.response?.status || error.status || null
  };
}

function formatLine(message, meta = {}) {
  const timestamp = moment.tz("Asia/Ho_Chi_Minh").format("YYYY-MM-DD HH:mm:ss");
  const level = String(meta.level || "info").toUpperCase();
  const scope = meta.scope ? `[${meta.scope}] ` : "";
  const profile = getProfileName();
  return `${timestamp} [${level}] profile=${profile} pid=${process.pid} ${scope}${message}`.trim();
}

function appendLog(category, message, meta = {}) {
  const logRoot = getLogRoot();
  const dateFolder = moment.tz("Asia/Ho_Chi_Minh").format("YYYY-MM-DD");
  const dailyDir = path.join(logRoot, dateFolder);
  const latestDir = path.join(logRoot, "latest");
  const dailyFile = path.join(dailyDir, `${category}.log`);
  const latestFile = path.join(latestDir, `${category}.log`);
  const line = formatLine(message, meta);

  ensureDir(dailyDir);
  ensureDir(latestDir);

  fs.appendFileSync(dailyFile, `${line}\n`, "utf8");
  fs.appendFileSync(latestFile, `${line}\n`, "utf8");
  trimLatestLog(latestFile, meta.maxLines || DEFAULT_MAX_LINES);
}

function writeStructuredFile(fileName, data) {
  const runtimeDir = getActiveRuntimeRoot();
  ensureDir(runtimeDir);
  fs.writeFileSync(path.join(runtimeDir, fileName), `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function writeCommandError(details = {}) {
  const serializedError = serializeError(details.error);
  const summary = [
    `command=${details.commandName || "unknown"}`,
    `thread=${details.threadID || "unknown"}`,
    `sender=${details.senderID || "unknown"}`,
    `message=${serializedError?.message || "unknown"}`
  ].join(" ");

  appendLog("command-errors", summary, { level: "error", scope: "COMMAND" });
  writeStructuredFile("last-command-error.json", {
    ...details,
    error: serializedError,
    recordedAt: new Date().toISOString()
  });
}

function writeRequestError(details = {}) {
  const serializedError = serializeError(details.error);
  const summary = [
    `service=${details.service || "request"}`,
    `label=${details.label || "unknown"}`,
    `host=${details.host || "unknown"}`,
    `message=${serializedError?.message || "unknown"}`
  ].join(" ");

  appendLog("request-errors", summary, { level: "error", scope: "REQUEST" });
  writeStructuredFile("last-request-error.json", {
    ...details,
    error: serializedError,
    recordedAt: new Date().toISOString()
  });
}

function writeCrashReport(kind, error, extra = {}) {
  const serializedError = serializeError(error);
  const message = `${kind}: ${serializedError?.message || "unknown crash"}`;
  const payload = {
    kind,
    error: serializedError,
    extra,
    recordedAt: new Date().toISOString()
  };

  appendLog("crash", message, { level: "error", scope: "CRASH" });
  writeStructuredFile("last-crash.json", payload);
}

function writeRestartEvent(message, meta = {}) {
  appendLog("restart", message, { level: "info", scope: meta.scope || "RESTART" });
}

module.exports = {
  appendLog,
  getLogRoot,
  serializeError,
  writeCommandError,
  writeCrashReport,
  writeRequestError,
  writeRestartEvent
};
