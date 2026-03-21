const fs = require("fs-extra");
const path = require("path");
const logger = require("../../utils/log");

module.exports.config = {
  name: "cmd",
  version: "2.0.0",
  hasPermssion: 3,
  credits: "vtr remake + Codex",
  description: "Quan ly va kiem soat module cua bot",
  commandCategory: "He Thong",
  usages: "[load/unload/loadAll/unloadAll/info/count] [ten module]",
  cooldowns: 5,
  dependencies: {
    "fs-extra": ""
  }
};

function getProjectDependencies() {
  return JSON.parse(fs.readFileSync(path.join(global.client.mainPath, "package.json"), "utf8")).dependencies || {};
}

function ensureCommandDependencies(command) {
  const dependencies = command?.config?.dependencies;
  if (!dependencies || typeof dependencies !== "object") return;

  const builtinModules = require("module").builtinModules;
  const projectDependencies = getProjectDependencies();

  for (const packageName of Object.keys(dependencies)) {
    const bundledPath = path.join(global.client.mainPath, "nodemodules", "node_modules", packageName);

    try {
      if (projectDependencies.hasOwnProperty(packageName) || builtinModules.includes(packageName)) {
        global.nodemodule[packageName] = require(packageName);
      } else {
        global.nodemodule[packageName] = require(bundledPath);
      }
    } catch (error) {
      const version = dependencies[packageName];
      const versionSuffix = version && version !== "*" ? `@${version}` : "";
      throw new Error(
        `Khong tim thay package "${packageName}" cho ${command.config.name}. Chay "npm install ${packageName}${versionSuffix}" roi load lai command. Loi goc: ${error.message || error}`
      );
    }
  }
}

function syncCommandEnv(command, configValue) {
  if (!command.config.envConfig || typeof command.config.envConfig !== "object") return;

  if (!global.configModule[command.config.name]) global.configModule[command.config.name] = {};
  if (!global.config[command.config.name]) global.config[command.config.name] = {};
  if (!configValue[command.config.name]) configValue[command.config.name] = {};

  for (const [key, defaultValue] of Object.entries(command.config.envConfig)) {
    if (typeof configValue[command.config.name][key] === "undefined") {
      configValue[command.config.name][key] = defaultValue || "";
    }

    if (typeof global.config[command.config.name][key] === "undefined") {
      global.config[command.config.name][key] = configValue[command.config.name][key];
    }

    global.configModule[command.config.name][key] = configValue[command.config.name][key];
  }
}

function getConfigValue() {
  const { configPath } = global.client;
  delete require.cache[require.resolve(configPath)];
  return require(configPath);
}

function persistConfig(configValue) {
  fs.writeFileSync(global.client.configPath, JSON.stringify(configValue, null, 4), "utf8");
}

function getCommandFilePath(nameModule) {
  return path.join(__dirname, `${nameModule}.js`);
}

function normalizeModuleList(moduleList = []) {
  return [...new Set(moduleList.map((item) => String(item || "").trim()).filter(Boolean))];
}

function loadCommand({ moduleList, threadID, messageID }) {
  const { api } = global.client;
  const normalizedModuleList = normalizeModuleList(moduleList);
  const configValue = getConfigValue();
  const errorList = [];
  let loadedCount = 0;

  fs.writeFileSync(`${global.client.configPath}.temp`, JSON.stringify(configValue, null, 4), "utf8");

  for (const nameModule of normalizedModuleList) {
    try {
      const commandFilePath = getCommandFilePath(nameModule);
      if (!fs.existsSync(commandFilePath)) {
        throw new Error(`Khong tim thay module ${nameModule}.js`);
      }

      delete require.cache[require.resolve(commandFilePath)];
      const command = require(commandFilePath);

      if (!command.config || typeof command.run !== "function" || !command.config.commandCategory) {
        throw new Error(`Module ${nameModule} khong dung dinh dang`);
      }

      ensureCommandDependencies(command);
      syncCommandEnv(command, configValue);

      if (typeof command.onLoad === "function") {
        command.onLoad({ configValue, api });
      }

      global.client.commands.delete(nameModule);
      global.client.commands.set(command.config.name, command);
      global.client.eventRegistered = global.client.eventRegistered.filter((info) => info !== command.config.name);
      if (command.handleEvent) global.client.eventRegistered.push(command.config.name);

      const disabledFileName = `${nameModule}.js`;
      configValue.commandDisabled = Array.isArray(configValue.commandDisabled) ? configValue.commandDisabled : [];
      global.config.commandDisabled = Array.isArray(global.config.commandDisabled) ? global.config.commandDisabled : [];
      configValue.commandDisabled = configValue.commandDisabled.filter((item) => item !== disabledFileName);
      global.config.commandDisabled = global.config.commandDisabled.filter((item) => item !== disabledFileName);

      loadedCount += 1;
      logger.loader(`Loaded command ${command.config.name}!`);
    } catch (error) {
      errorList.push(`- ${nameModule}: ${error.message || error}`);
    }
  }

  persistConfig(configValue);
  fs.removeSync(`${global.client.configPath}.temp`);

  if (errorList.length) {
    api.sendMessage(`Load command co loi:\n${errorList.join("\n")}`, threadID, messageID);
  }

  return api.sendMessage(`Da tai thanh cong ${loadedCount}/${normalizedModuleList.length} command.`, threadID, messageID);
}

function unloadModule({ moduleList, threadID, messageID }) {
  const { api } = global.client;
  const normalizedModuleList = normalizeModuleList(moduleList).filter((item) => item !== "cmd");
  const configValue = getConfigValue();

  fs.writeFileSync(`${global.client.configPath}.temp`, JSON.stringify(configValue, null, 4), "utf8");

  configValue.commandDisabled = Array.isArray(configValue.commandDisabled) ? configValue.commandDisabled : [];
  global.config.commandDisabled = Array.isArray(global.config.commandDisabled) ? global.config.commandDisabled : [];

  for (const nameModule of normalizedModuleList) {
    global.client.commands.delete(nameModule);
    global.client.eventRegistered = global.client.eventRegistered.filter((item) => item !== nameModule);

    const disabledFileName = `${nameModule}.js`;
    if (!configValue.commandDisabled.includes(disabledFileName)) configValue.commandDisabled.push(disabledFileName);
    if (!global.config.commandDisabled.includes(disabledFileName)) global.config.commandDisabled.push(disabledFileName);

    logger.loader(`Unloaded command ${nameModule}!`);
  }

  persistConfig(configValue);
  fs.removeSync(`${global.client.configPath}.temp`);

  return api.sendMessage(`Da unload ${normalizedModuleList.length} command.`, threadID, messageID);
}

function listAllCommands() {
  return fs
    .readdirSync(__dirname)
    .filter((file) => file.endsWith(".js") && !file.includes("example"))
    .map((file) => file.replace(/\.js$/i, ""));
}

module.exports.run = function ({ event, args, api }) {
  if (!global.config.ADMINBOT.includes(String(event.senderID))) {
    return api.sendMessage("Ban khong co quyen quan ly command.", event.threadID, event.messageID);
  }

  const { threadID, messageID } = event;
  let moduleList = args.slice(1);

  switch (args[0]) {
    case "count":
      return api.sendMessage(`Hien tai co ${global.client.commands.size} command dang duoc load.`, threadID, messageID);
    case "load":
      if (!moduleList.length) return api.sendMessage("Nhap ten module can load.", threadID, messageID);
      return loadCommand({ moduleList, threadID, messageID });
    case "unload":
      if (!moduleList.length) return api.sendMessage("Nhap ten module can unload.", threadID, messageID);
      return unloadModule({ moduleList, threadID, messageID });
    case "loadAll":
      moduleList = listAllCommands();
      return loadCommand({ moduleList, threadID, messageID });
    case "unloadAll":
      moduleList = listAllCommands().filter((item) => item !== "cmd");
      return unloadModule({ moduleList, threadID, messageID });
    case "info": {
      const command = global.client.commands.get(moduleList.join("") || "");
      if (!command) return api.sendMessage("Khong tim thay command can xem.", threadID, messageID);

      const { name, version, hasPermssion, credits, cooldowns, dependencies } = command.config;
      return api.sendMessage(
        [
          `=== ${String(name || "").toUpperCase()} ===`,
          `Tac gia: ${credits}`,
          `Phien ban: ${version}`,
          `Quyen: ${hasPermssion === 0 ? "Nguoi dung" : hasPermssion === 1 ? "Quan tri vien" : hasPermssion === 2 ? "NDH" : "Admin bot"}`,
          `Cooldown: ${cooldowns} giay`,
          `Package: ${Object.keys(dependencies || {}).join(", ") || "Khong co"}`
        ].join("\n"),
        threadID,
        messageID
      );
    }
    default:
      return global.utils.throwError(this.config.name, threadID, messageID);
  }
};

module.exports._internals = {
  ensureCommandDependencies,
  getCommandFilePath,
  listAllCommands,
  loadCommand,
  normalizeModuleList,
  persistConfig,
  syncCommandEnv,
  unloadModule
};
