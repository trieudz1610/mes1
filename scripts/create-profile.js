const fs = require("fs");
const path = require("path");
const minimist = require("minimist");
const { loadRuntimeConfig, writeJsonFile } = require("../config/runtime");
const {
  ensureProfileDirectories,
  getManifestPath,
  getProfileRoot,
  loadProfileManifest,
  normalizeProfileName
} = require("../config/profile");

const args = minimist(process.argv.slice(2), {
  boolean: ["force", "enable"],
  alias: {
    n: "name",
    f: "force",
    e: "enable"
  }
});

const projectRoot = path.resolve(__dirname, "..");
const requestedName = args.name || args._[0];

if (!requestedName) {
  console.error("Thieu ten profile. Vi du: node scripts/create-profile.js --name acc2");
  process.exit(1);
}

const profileName = normalizeProfileName(requestedName);
const profileRoot = getProfileRoot(projectRoot, profileName);
const configPath = path.join(profileRoot, "config.local.json");
const appStatePath = path.join(profileRoot, "appstate.json");

if (fs.existsSync(configPath) && !args.force) {
  console.error(`Profile ${profileName} da ton tai. Them --force neu ban muon ghi de.`);
  process.exit(1);
}

function upsertManifestProfile() {
  const manifestPath = getManifestPath(projectRoot);
  const currentProfiles = loadProfileManifest(projectRoot);
  const filteredProfiles = currentProfiles.filter((profile) => profile.name !== profileName);
  filteredProfiles.push({
    name: profileName,
    label: profileName,
    enabled: args.enable !== false
  });

  writeJsonFile(manifestPath, {
    profiles: filteredProfiles
  });
}

function main() {
  const runtime = loadRuntimeConfig(projectRoot);
  const nextConfig = JSON.parse(JSON.stringify(runtime.config));

  if (nextConfig.DATABASE?.sqlite) {
    nextConfig.DATABASE.sqlite.storage = "data.sqlite";
  }

  nextConfig.APPSTATEPATH = "appstate.json";
  nextConfig.profile = profileName;

  ensureProfileDirectories(projectRoot, profileName);
  writeJsonFile(configPath, nextConfig);

  if (!fs.existsSync(appStatePath)) {
    fs.writeFileSync(appStatePath, "[]\n", "utf8");
  }

  if (args.enable) {
    upsertManifestProfile();
  }

  console.log(`Tao profile OK: ${profileName}`);
  console.log(`Config: ${configPath}`);
  console.log(`Appstate: ${appStatePath}`);
  console.log(`DB mac dinh: ${path.join(profileRoot, "data.sqlite")}`);
  if (args.enable) {
    console.log(`Da them ${profileName} vao profiles/accounts.json`);
  }
}

main();
