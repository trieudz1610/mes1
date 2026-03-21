const fs = require("fs");
const path = require("path");
const minimist = require("minimist");
const { copySync, ensureDirSync, existsSync } = require("fs-extra");
const { loadRuntimeConfig } = require("../config/runtime");
const { resolveProfilePath } = require("../config/profile");

const args = minimist(process.argv.slice(2));
const projectRoot = path.resolve(__dirname, "..");
const runtime = loadRuntimeConfig(projectRoot, {
  profileName: args.profile || args.p || process.env.BOT_PROFILE
});
const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const backupRoot = path.join(projectRoot, "backups");
const backupSuffix = runtime.profileName && runtime.profileName !== "default" ? `-${runtime.profileName}` : "";
const backupName = args.name || `runtime-backup${backupSuffix}-${timestamp}`;
const targetDir = path.join(backupRoot, backupName);

function safeCopy(sourcePath, destinationPath) {
  if (!existsSync(sourcePath)) return false;
  ensureDirSync(path.dirname(destinationPath));
  copySync(sourcePath, destinationPath, { overwrite: true });
  return true;
}

function main() {
  ensureDirSync(targetDir);

  const appStatePath = resolveProfilePath(projectRoot, runtime.profileName, runtime.config.APPSTATEPATH || "appstate.json");
  const databaseDialect = Object.keys(runtime.config.DATABASE || {})[0];
  const databaseStorage = databaseDialect
    ? resolveProfilePath(projectRoot, runtime.profileName, runtime.config.DATABASE[databaseDialect].storage)
    : null;
  const cacheDataPath = path.join(projectRoot, "modules", "commands", "cache", "data");

  const copied = [];

  if (safeCopy(runtime.configPath, path.join(targetDir, "config.local.json"))) copied.push("config.local.json");
  if (safeCopy(appStatePath, path.join(targetDir, path.basename(appStatePath)))) copied.push(path.basename(appStatePath));
  if (databaseStorage && safeCopy(databaseStorage, path.join(targetDir, path.basename(databaseStorage)))) copied.push(path.basename(databaseStorage));
  if (safeCopy(cacheDataPath, path.join(targetDir, "cache-data"))) copied.push("cache-data/");

  fs.writeFileSync(path.join(targetDir, "manifest.json"), `${JSON.stringify({
    createdAt: new Date().toISOString(),
    profile: runtime.profileName,
    sourceConfig: runtime.configPath,
    appStatePath,
    databaseStorage,
    copied
  }, null, 2)}\n`, "utf8");

  console.log(`Backup OK: ${targetDir}`);
  console.log(`Da sao luu: ${copied.join(", ") || "khong co file nao"}`);
}

main();
