const fs = require("fs");
const path = require("path");
const {
  ensureProfileDirectories,
  getProfileRoot,
  getRuntimeRoot,
  isDefaultProfile,
  normalizeProfileName
} = require("./profile");

const ENV_FILES = [".env", ".env.local"];
const RUNTIME_CONFIG_FILE = "config.local.json";
const LEGACY_CONFIG_FILE = "config.json";
const EXAMPLE_CONFIG_FILE = "config.example.json";

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJsonFile(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 4)}\n`, "utf8");
}

function parseBoolean(value) {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().toLowerCase();
  if (["true", "1", "yes", "on"].includes(normalized)) return true;
  if (["false", "0", "no", "off"].includes(normalized)) return false;
  return undefined;
}

function parseArray(value) {
  if (typeof value !== "string") return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseEnvFile(content) {
  const entries = {};

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) continue;

    const key = line.slice(0, separatorIndex).trim();
    let value = line.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith("\"") && value.endsWith("\"")) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    value = value
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "\r")
      .replace(/\\t/g, "\t");

    entries[key] = value;
  }

  return entries;
}

function getEnvFilePaths(mainPath, profileName) {
  const normalized = normalizeProfileName(profileName);
  const envFilePaths = ENV_FILES.map((fileName) => path.join(mainPath, fileName));

  if (!isDefaultProfile(normalized)) {
    const profileRoot = getProfileRoot(mainPath, normalized);
    envFilePaths.push(...ENV_FILES.map((fileName) => path.join(profileRoot, fileName)));
  }

  return envFilePaths;
}

function loadEnvFiles(mainPath, options = {}) {
  const requestedProfile = normalizeProfileName(options.profileName || process.env.BOT_PROFILE);
  const usedEnvFiles = [];

  for (const filePath of getEnvFilePaths(mainPath, requestedProfile)) {
    if (!fs.existsSync(filePath)) continue;

    const parsedEntries = parseEnvFile(fs.readFileSync(filePath, "utf8"));
    Object.entries(parsedEntries).forEach(([key, value]) => {
      process.env[key] = value;
    });
    usedEnvFiles.push(filePath);
  }

  return usedEnvFiles;
}

function applyEnvOverrides(config) {
  const nextConfig = JSON.parse(JSON.stringify(config || {}));
  const prefix = process.env.BOT_PREFIX;
  const language = process.env.BOT_LANGUAGE;
  const appStatePath = process.env.BOT_APPSTATE_PATH;
  const botName = process.env.BOT_NAME;
  const adminIds = parseArray(process.env.BOT_ADMIN_IDS);
  const ndhIds = parseArray(process.env.BOT_NDH_IDS);
  const allowInbox = parseBoolean(process.env.BOT_ALLOW_INBOX);
  const adminOnly = parseBoolean(process.env.BOT_ADMIN_ONLY);
  const developerMode = parseBoolean(process.env.BOT_DEVELOPER_MODE);
  const saveAppStateOnStart = parseBoolean(process.env.BOT_SAVE_APPSTATE_ON_START);
  const wolframKey = process.env.WOLFRAM_APP_ID;
  const randomNameApiKey = process.env.RANDOMNAME_APIKEY;
  const tikinfoApiKey = process.env.TIKINFO_APIKEY;
  const minecraftApiKey = process.env.MINECRAFT_APIKEY;
  const subnauApiKey = process.env.SUBNAU_APIKEY;
  const subnauticaApiKey = process.env.SUBNAUTICA_APIKEY;

  if (prefix) nextConfig.PREFIX = prefix;
  if (language) nextConfig.language = language;
  if (appStatePath) nextConfig.APPSTATEPATH = appStatePath;
  if (botName) nextConfig.BOTNAME = botName;
  if (adminIds.length) nextConfig.ADMINBOT = adminIds;
  if (ndhIds.length) nextConfig.NDH = ndhIds;
  if (allowInbox !== undefined) nextConfig.allowInbox = allowInbox;
  if (adminOnly !== undefined) nextConfig.adminOnly = adminOnly;
  if (developerMode !== undefined) nextConfig.DeveloperMode = developerMode;
  if (saveAppStateOnStart !== undefined) nextConfig.saveAppStateOnStart = saveAppStateOnStart;

  nextConfig.math = nextConfig.math || {};
  nextConfig.randomname = nextConfig.randomname || {};
  nextConfig.tikinfo = nextConfig.tikinfo || {};
  nextConfig.minecraft = nextConfig.minecraft || {};
  nextConfig.subnau = nextConfig.subnau || {};
  nextConfig.subnautica = nextConfig.subnautica || {};

  if (wolframKey) nextConfig.math.WOLFRAM = wolframKey;
  if (randomNameApiKey) nextConfig.randomname.APIKEY = randomNameApiKey;
  if (tikinfoApiKey) nextConfig.tikinfo.apikey = tikinfoApiKey;
  if (minecraftApiKey) nextConfig.minecraft.APIKEY = minecraftApiKey;
  if (subnauApiKey) nextConfig.subnau.APIKEY = subnauApiKey;
  if (subnauticaApiKey) nextConfig.subnautica.APIKEY = subnauticaApiKey;

  return nextConfig;
}

function applyProfileDefaults(config, profileName) {
  const nextConfig = JSON.parse(JSON.stringify(config || {}));

  if (!nextConfig.APPSTATEPATH) nextConfig.APPSTATEPATH = "appstate.json";
  if (!nextConfig.DATABASE || typeof nextConfig.DATABASE !== "object") {
    nextConfig.DATABASE = {
      sqlite: {
        storage: "data.sqlite"
      }
    };
  }

  const dialect = Object.keys(nextConfig.DATABASE)[0];
  if (dialect && !nextConfig.DATABASE[dialect].storage) {
    nextConfig.DATABASE[dialect].storage = "data.sqlite";
  }

  nextConfig.profile = normalizeProfileName(profileName);
  return nextConfig;
}

function resolveConfigPaths(mainPath, options = {}) {
  const profileName = normalizeProfileName(options.profileName || process.env.BOT_PROFILE);
  const profileRoot = getProfileRoot(mainPath, profileName);

  return {
    profileName,
    profileRoot,
    runtimeRoot: getRuntimeRoot(mainPath, profileName),
    runtimeConfigPath: path.join(profileRoot, RUNTIME_CONFIG_FILE),
    legacyConfigPath: path.join(profileRoot, LEGACY_CONFIG_FILE),
    exampleConfigPath: path.join(mainPath, EXAMPLE_CONFIG_FILE)
  };
}

function loadRuntimeConfig(mainPath, options = {}) {
  const profileName = normalizeProfileName(options.profileName || process.env.BOT_PROFILE);
  const usedEnvFiles = loadEnvFiles(mainPath, { profileName });
  const {
    profileRoot,
    runtimeRoot,
    runtimeConfigPath,
    legacyConfigPath,
    exampleConfigPath
  } = resolveConfigPaths(mainPath, { profileName });
  const runtimeTempPath = `${runtimeConfigPath}.temp`;

  ensureProfileDirectories(mainPath, profileName);

  let sourcePath = [runtimeConfigPath, legacyConfigPath].find((filePath) => fs.existsSync(filePath));
  if (!sourcePath && fs.existsSync(exampleConfigPath)) {
    const seededConfig = applyProfileDefaults(readJsonFile(exampleConfigPath), profileName);
    writeJsonFile(runtimeConfigPath, seededConfig);
    sourcePath = runtimeConfigPath;
  }

  if (!sourcePath && !fs.existsSync(runtimeTempPath)) {
    throw new Error(
      `Khong tim thay file cau hinh. Tao ${RUNTIME_CONFIG_FILE} cho profile "${profileName}" truoc khi chay bot.`
    );
  }

  let config;
  let loadedFromPath = sourcePath;

  try {
    config = readJsonFile(sourcePath || runtimeTempPath);
    if (!loadedFromPath) loadedFromPath = runtimeTempPath;
  } catch (error) {
    if (!fs.existsSync(runtimeTempPath)) throw error;
    config = readJsonFile(runtimeTempPath);
    loadedFromPath = runtimeTempPath;
  }

  const normalizedConfig = applyProfileDefaults(applyEnvOverrides(config), profileName);

  if (!fs.existsSync(runtimeConfigPath)) {
    writeJsonFile(runtimeConfigPath, normalizedConfig);
  }

  return {
    config: normalizedConfig,
    configPath: runtimeConfigPath,
    tempPath: runtimeTempPath,
    sourcePath: loadedFromPath,
    usedEnvFiles,
    exampleConfigPath,
    legacyConfigPath,
    profileName,
    profileRoot,
    runtimeRoot
  };
}

module.exports = {
  applyEnvOverrides,
  loadEnvFiles,
  loadRuntimeConfig,
  parseEnvFile,
  resolveConfigPaths,
  writeJsonFile
};
