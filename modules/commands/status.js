const healthService = require("../../includes/services/healthService");

module.exports.config = {
  name: "status",
  version: "1.0.0",
  hasPermssion: 0,
  credits: "Codex + vtr remake",
  description: "Xem suc khoe hien tai cua bot",
  commandCategory: "He Thong",
  usages: "",
  cooldowns: 5
};

function formatQueue(snapshot) {
  const queue = snapshot.requestQueue || {};
  return `${queue.active || 0} active | ${queue.queued || 0} queued | ${queue.retried || 0} retried | ${queue.failed || 0} failed`;
}

module.exports.run = async function ({ api, event }) {
  const snapshot = healthService.persistSnapshot({ threadID: String(event.threadID) });
  const databaseStatus = snapshot.database?.status || "unknown";
  const listenerStatus = snapshot.listener?.status || "unknown";
  const lastError = snapshot.lastCommandError?.error?.message || snapshot.lastRequestError?.error?.message || "khong co";

  const body = [
    "== STATUS BOT ==",
    `Profile: ${snapshot.profile || global.client?.profileName || "default"}`,
    `Trang thai: ${snapshot.status}`,
    `Uptime: ${snapshot.uptimeText}`,
    `RAM: RSS ${snapshot.memory.rssMB} MB | Heap ${snapshot.memory.heapUsedMB}/${snapshot.memory.heapTotalMB} MB`,
    `Command/Event: ${snapshot.commandsLoaded}/${snapshot.eventsLoaded}`,
    `DB: ${databaseStatus}`,
    `Listener: ${listenerStatus}`,
    `Queue: ${formatQueue(snapshot)}`,
    `Thread hien tai: ${snapshot.currentThreadID || event.threadID}`,
    `PID: ${snapshot.pid}`,
    `Loi gan nhat: ${lastError}`
  ].join("\n");

  return api.sendMessage(body, event.threadID, event.messageID);
};
