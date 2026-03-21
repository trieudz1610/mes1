const assert = require("assert");
const fs = require("fs");
const path = require("path");

const projectRoot = path.resolve(__dirname, "..");
process.chdir(projectRoot);
const { loadRuntimeConfig } = require("../config/runtime");
const {
  findMediaJsonFile,
  loadMediaPool,
  normalizeLookupKey,
  randomMediaJsonAliasMap
} = require("../includes/services/mediaService");

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function main() {
  const runtime = loadRuntimeConfig(projectRoot);

  global.client = {
    mainPath: projectRoot,
    configPath: runtime.configPath,
    commands: new Map(),
    events: new Map(),
    cooldowns: new Map(),
    eventRegistered: [],
    handleSchedule: [],
    handleReaction: [],
    handleReply: []
  };
  global.config = runtime.config;
  global.configModule = {};
  global.data = {
    threadData: new Map(),
    threadInfo: new Map(),
    userName: new Map(),
    userBanned: new Map(),
    threadBanned: new Map(),
    commandBanned: new Map(),
    threadAllowNSFW: [],
    allUserID: [],
    allCurrenciesID: [],
    allThreadID: []
  };
  global.nodemodule = new Proxy({}, {
    get(target, property) {
      if (!Object.prototype.hasOwnProperty.call(target, property)) {
        target[property] = require(String(property));
      }
      return target[property];
    }
  });
  global.utils = require("../utils");
  global.getText = () => "";

  assert(runtime.config, "Runtime config khong load duoc");
  assert(typeof runtime.config.PREFIX === "string" && runtime.config.PREFIX.trim(), "PREFIX khong hop le");
  assert(Array.isArray(runtime.config.commandDisabled), "commandDisabled phai la array");

  const commandsDir = path.join(projectRoot, "modules", "commands");
  const commandFiles = fs
    .readdirSync(commandsDir)
    .filter((fileName) => fileName.endsWith(".js") && !fileName.includes("example"));

  let loadedCommands = 0;
  for (const commandFile of commandFiles) {
    if (runtime.config.commandDisabled.includes(commandFile)) continue;

    const commandModule = require(path.join(commandsDir, commandFile));
    assert(commandModule.config, `${commandFile} thieu config`);
    assert(typeof commandModule.run === "function", `${commandFile} thieu ham run`);
    loadedCommands += 1;
  }

  assert(loadedCommands > 0, "Khong load duoc command nao");

  const prefixRegex = new RegExp(`^${escapeRegex(runtime.config.PREFIX)}\\s*`);
  assert(prefixRegex.test(`${runtime.config.PREFIX}du`), "Prefix parser mau khong hop le");
  assert(normalizeLookupKey("dú") === "du", "Normalize ten anh bi sai");

  const duMedia = findMediaJsonFile(["du"], { mainPath: projectRoot });
  assert(duMedia, "Khong tim thay du.json");
  assert(loadMediaPool(duMedia, "du").length > 0, "du.json khong co media hop le");

  const animeAliases = randomMediaJsonAliasMap.anime || [];
  const animeMedia = findMediaJsonFile(["anime", ...animeAliases], { mainPath: projectRoot });
  assert(animeMedia, "Khong tim thay media JSON cho anime");

  console.log(`Smoke test OK: ${loadedCommands} commands, prefix "${runtime.config.PREFIX}", media JSON du/anime san sang.`);
  process.exit(0);
}

try {
  main();
} catch (error) {
  console.error(error);
  process.exit(1);
}
