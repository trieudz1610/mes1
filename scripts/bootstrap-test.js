const assert = require("assert");
const fs = require("fs");
const path = require("path");

const projectRoot = path.resolve(__dirname, "..");
process.chdir(projectRoot);
const { loadRuntimeConfig, writeJsonFile } = require("../config/runtime");
const healthService = require("../includes/services/healthService");
const mediaService = require("../includes/services/mediaService");
const handleCommandFactory = require("../includes/handle/handleCommand");
const cmdCommand = require("../modules/commands/cmd");
const statusCommand = require("../modules/commands/status");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createApiRecorder() {
  const calls = [];

  return {
    calls,
    api: {
      sendMessage(payload, threadID, callbackOrMessageID, messageID) {
        calls.push({
          payload,
          threadID,
          messageID: typeof callbackOrMessageID === "string" ? callbackOrMessageID : messageID
        });

        if (typeof callbackOrMessageID === "function") {
          callbackOrMessageID(null, { messageID: "test-message" });
        }

        return Promise.resolve({ messageID: "test-message" });
      },
      unsendMessage() {
        return Promise.resolve();
      },
      setMessageReaction(_, __, callback) {
        if (typeof callback === "function") callback(null);
        return Promise.resolve();
      }
    }
  };
}

function getMessageText(call) {
  if (!call) return "";
  if (typeof call.payload === "string") return call.payload;
  return String(call.payload?.body || "");
}

function createGlobals(runtimeConfig, tempConfigPath) {
  global.client = {
    mainPath: projectRoot,
    configPath: tempConfigPath,
    configTempPath: `${tempConfigPath}.temp`,
    commands: new Map(),
    events: new Map(),
    cooldowns: new Map(),
    eventRegistered: [],
    handleSchedule: [],
    handleReaction: [],
    handleReply: [],
    requestQueueStats: {
      active: 0,
      queued: 0,
      completed: 0,
      failed: 0,
      retried: 0,
      total: 0,
      concurrency: 4,
      lastError: null
    }
  };

  global.config = clone(runtimeConfig.config);
  global.config.commandDisabled = Array.isArray(global.config.commandDisabled) ? [...global.config.commandDisabled] : [];
  global.config.eventDisabled = Array.isArray(global.config.eventDisabled) ? [...global.config.eventDisabled] : [];
  global.config.ADMINBOT = ["999"];
  global.config.NDH = ["888"];
  global.config.allowInbox = true;
  global.config.adminOnly = false;
  global.config.ndhOnly = false;
  global.config.adminPaseOnly = false;
  global.config.DeveloperMode = false;
  global.config.PREFIX = global.config.PREFIX || "/";
  global.config.version = global.config.version || "test";

  global.configModule = {};
  global.moduleData = [];
  global.language = {};
  global.nodemodule = new Proxy({}, {
    get(target, property) {
      if (!Object.prototype.hasOwnProperty.call(target, property)) {
        target[property] = require(String(property));
      }
      return target[property];
    }
  });

  global.data = {
    threadInfo: new Map(),
    threadData: new Map(),
    userName: new Map(),
    userBanned: new Map(),
    threadBanned: new Map(),
    commandBanned: new Map(),
    threadAllowNSFW: [],
    allUserID: [],
    allCurrenciesID: [],
    allThreadID: ["thread-test"]
  };

  global.utils = require("../utils");
  global.getText = (...args) => args.filter((item) => typeof item !== "undefined").join(" ");

  healthService.ensureHealthState();
  healthService.setBootStatus("ready");
  healthService.setDatabaseStatus("ok");
  healthService.setListenerStatus("active", { transport: "test" });
}

async function testConfigWrite(runtimeConfig, tempConfigPath) {
  const nextConfig = clone(runtimeConfig.config);
  nextConfig.PREFIX = "/";
  nextConfig.commandDisabled = [];
  nextConfig.eventDisabled = [];

  writeJsonFile(tempConfigPath, nextConfig);

  const savedConfig = JSON.parse(fs.readFileSync(tempConfigPath, "utf8"));
  assert.strictEqual(savedConfig.PREFIX, "/", "Khong ghi duoc config local tam");
}

async function testLoadUnload(tempConfigPath) {
  const { api } = createApiRecorder();
  global.client.api = api;
  global.client.commands = new Map([
    ["cmd", cmdCommand],
    ["status", statusCommand]
  ]);

  cmdCommand._internals.unloadModule({
    moduleList: ["status"],
    threadID: "thread-test",
    messageID: "m-unload"
  });

  assert.strictEqual(global.client.commands.has("status"), false, "Unload command that bai");
  const afterUnload = JSON.parse(fs.readFileSync(tempConfigPath, "utf8"));
  assert(afterUnload.commandDisabled.includes("status.js"), "Unload khong ghi commandDisabled");

  cmdCommand._internals.loadCommand({
    moduleList: ["status"],
    threadID: "thread-test",
    messageID: "m-load"
  });

  assert.strictEqual(global.client.commands.has("status"), true, "Load command that bai");
  const afterLoad = JSON.parse(fs.readFileSync(tempConfigPath, "utf8"));
  assert(!afterLoad.commandDisabled.includes("status.js"), "Load khong bo disabled command");
}

async function testPermissions() {
  let adminExecuted = false;
  let ndhExecuted = false;
  const restrictedCommand = {
    config: {
      name: "checkperm",
      commandCategory: "He Thong",
      hasPermssion: 0,
      cooldowns: 0
    },
    run: async () => {
      adminExecuted = true;
    }
  };

  const Threads = {
    getInfo: async () => ({ adminIDs: [] })
  };

  const adminOnlyRecorder = createApiRecorder();
  global.client.api = adminOnlyRecorder.api;
  global.client.commands = new Map([["checkperm", restrictedCommand]]);
  global.client.cooldowns = new Map();
  global.config.adminOnly = true;
  global.config.ndhOnly = false;

  const adminOnlyHandler = handleCommandFactory({
    api: adminOnlyRecorder.api,
    models: {},
    Users: {},
    Threads,
    Currencies: {}
  });

  await adminOnlyHandler({
    event: {
      senderID: "777",
      threadID: "thread-test",
      messageID: "m-admin-only",
      body: `${global.config.PREFIX}checkperm`,
      isGroup: false
    }
  });

  assert.strictEqual(adminOnlyRecorder.calls.length, 1, "adminOnly khong chan command");
  assert.strictEqual(adminExecuted, false, "adminOnly van cho command chay");

  const ndhRecorder = createApiRecorder();
  global.client.api = ndhRecorder.api;
  global.client.cooldowns = new Map();
  global.config.adminOnly = false;
  global.config.ndhOnly = true;
  restrictedCommand.run = async () => {
    ndhExecuted = true;
  };

  const ndhOnlyHandler = handleCommandFactory({
    api: ndhRecorder.api,
    models: {},
    Users: {},
    Threads,
    Currencies: {}
  });

  await ndhOnlyHandler({
    event: {
      senderID: "777",
      threadID: "thread-test",
      messageID: "m-ndh-only",
      body: `${global.config.PREFIX}checkperm`,
      isGroup: false
    }
  });

  assert.strictEqual(ndhRecorder.calls.length, 1, "ndhOnly khong chan command");
  assert.strictEqual(ndhExecuted, false, "ndhOnly van cho command chay");
  global.config.ndhOnly = false;
}

async function testPrefixAndStatus() {
  const prefixRecorder = createApiRecorder();
  let receivedArgs = null;

  const echoCommand = {
    config: {
      name: "echo",
      commandCategory: "He Thong",
      hasPermssion: 0,
      cooldowns: 0
    },
    run: async ({ args }) => {
      receivedArgs = args;
    }
  };

  const Threads = {
    getInfo: async () => ({ adminIDs: [] })
  };

  global.client.api = prefixRecorder.api;
  global.client.commands = new Map([
    ["echo", echoCommand],
    ["status", statusCommand]
  ]);
  global.client.cooldowns = new Map();

  const handler = handleCommandFactory({
    api: prefixRecorder.api,
    models: {},
    Users: {},
    Threads,
    Currencies: {}
  });

  await handler({
    event: {
      senderID: "999",
      threadID: "thread-test",
      messageID: "m-prefix",
      body: `${global.config.PREFIX}echo hello world`,
      isGroup: false
    }
  });

  assert.deepStrictEqual(receivedArgs, ["hello", "world"], "Parse prefix/args bi sai");

  await handler({
    event: {
      senderID: "999",
      threadID: "thread-test",
      messageID: "m-status",
      body: `${global.config.PREFIX}status`,
      isGroup: false
    }
  });

  const statusText = getMessageText(prefixRecorder.calls[prefixRecorder.calls.length - 1]);
  assert(statusText.includes("== STATUS BOT =="), "Lenh /status khong tra ve text dung");
  assert(statusText.includes("PID:"), "Lenh /status khong hien thi PID");
}

async function testRandomMediaFallback() {
  const mediaRecorder = createApiRecorder();
  const Threads = {
    getInfo: async () => ({ adminIDs: [] })
  };

  global.client.api = mediaRecorder.api;
  global.client.commands = new Map();
  global.client.cooldowns = new Map();

  let invoked = false;
  const originalSendRandomMedia = mediaService.sendRandomMediaFromJson;
  mediaService.sendRandomMediaFromJson = async ({ commandName }) => {
    invoked = true;
    return commandName === "du";
  };

  try {
    const handler = handleCommandFactory({
      api: mediaRecorder.api,
      models: {},
      Users: {},
      Threads,
      Currencies: {}
    });

    await handler({
      event: {
        senderID: "999",
        threadID: "thread-test",
        messageID: "m-media",
        body: `${global.config.PREFIX}du`,
        isGroup: false
      }
    });
  } finally {
    mediaService.sendRandomMediaFromJson = originalSendRandomMedia;
  }

  assert.strictEqual(invoked, true, "Fallback media JSON khong duoc goi");
  assert.strictEqual(mediaRecorder.calls.length, 0, "Fallback media JSON bi roi vao nhanh bao loi");
}

async function main() {
  const runtimeConfig = loadRuntimeConfig(projectRoot);
  const tempConfigPath = path.join(projectRoot, "runtime", "bootstrap-test.config.json");

  fs.mkdirSync(path.dirname(tempConfigPath), { recursive: true });

  try {
    await testConfigWrite(runtimeConfig, tempConfigPath);
    createGlobals(runtimeConfig, tempConfigPath);
    await testLoadUnload(tempConfigPath);
    await testPermissions();
    await testPrefixAndStatus();
    await testRandomMediaFallback();
    console.log("Bootstrap test OK: config local, load/unload, permission, prefix, /status va random media deu san sang.");
  } finally {
    fs.rmSync(tempConfigPath, { force: true });
    fs.rmSync(`${tempConfigPath}.temp`, { force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
