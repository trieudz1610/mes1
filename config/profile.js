const fs = require("fs");
const path = require("path");

const DEFAULT_PROFILE = "default";
const PROFILES_DIR = "profiles";
const MANIFEST_FILE = "accounts.json";

function normalizeProfileName(value) {
  const rawValue = String(value || process.env.BOT_PROFILE || DEFAULT_PROFILE).trim().toLowerCase();
  const safeValue = rawValue.replace(/[^a-z0-9_-]/g, "-").replace(/^-+|-+$/g, "");
  return safeValue || DEFAULT_PROFILE;
}

function getProfileIndex(profileName, fallbackIndex = 0) {
  const normalized = normalizeProfileName(profileName);
  if (normalized === DEFAULT_PROFILE) return 0;

  const match = normalized.match(/(\d+)$/);
  if (match) return parseInt(match[1], 10);
  if (Number.isInteger(fallbackIndex) && fallbackIndex >= 0) return fallbackIndex;

  return normalized.split("").reduce((total, char) => total + char.charCodeAt(0), 0) % 1000;
}

function getProfileInternalPort(profileName, fallbackIndex = 0, basePort = 3004) {
  return basePort + getProfileIndex(profileName, fallbackIndex);
}

function isDefaultProfile(profileName) {
  return normalizeProfileName(profileName) === DEFAULT_PROFILE;
}

function getProfilesRoot(mainPath) {
  return path.join(mainPath, PROFILES_DIR);
}

function getProfileRoot(mainPath, profileName) {
  const normalized = normalizeProfileName(profileName);
  if (isDefaultProfile(normalized)) return mainPath;
  return path.join(getProfilesRoot(mainPath), normalized);
}

function getRuntimeRoot(mainPath, profileName) {
  return path.join(getProfileRoot(mainPath, profileName), "runtime");
}

function getLogsRoot(mainPath, profileName) {
  return path.join(getProfileRoot(mainPath, profileName), "logs");
}

function ensureProfileDirectories(mainPath, profileName) {
  const profileRoot = getProfileRoot(mainPath, profileName);
  fs.mkdirSync(profileRoot, { recursive: true });
  fs.mkdirSync(getRuntimeRoot(mainPath, profileName), { recursive: true });
  fs.mkdirSync(getLogsRoot(mainPath, profileName), { recursive: true });
  return profileRoot;
}

function resolveProfilePath(mainPath, profileName, targetPath) {
  if (!targetPath) return null;
  if (path.isAbsolute(targetPath)) return targetPath;
  return path.resolve(getProfileRoot(mainPath, profileName), targetPath);
}

function getManifestPath(mainPath) {
  return path.join(getProfilesRoot(mainPath), MANIFEST_FILE);
}

function normalizeManifestEntry(entry = {}, index = 0) {
  const profileName = normalizeProfileName(entry.name || entry.profile || entry.id || `acc${index + 1}`);
  return {
    name: profileName,
    label: String(entry.label || entry.displayName || profileName),
    enabled: entry.enabled !== false
  };
}

function loadProfileManifest(mainPath) {
  const manifestPath = getManifestPath(mainPath);
  if (!fs.existsSync(manifestPath)) return [];

  const rawManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const rawProfiles = Array.isArray(rawManifest)
    ? rawManifest
    : Array.isArray(rawManifest?.profiles)
      ? rawManifest.profiles
      : [];

  return rawProfiles
    .map((entry, index) => normalizeManifestEntry(entry, index))
    .filter((entry, index, list) => list.findIndex((item) => item.name === entry.name) === index);
}

function resolveLaunchProfiles(mainPath, options = {}) {
  const forcedProfile = options.profileName || process.env.BOT_PROFILE;
  if (forcedProfile) {
    const normalized = normalizeProfileName(forcedProfile);
    return [{ name: normalized, label: normalized, enabled: true }];
  }

  const manifestProfiles = loadProfileManifest(mainPath).filter((profile) => profile.enabled);
  if (manifestProfiles.length) return manifestProfiles;

  return [{ name: DEFAULT_PROFILE, label: DEFAULT_PROFILE, enabled: true }];
}

function buildProfileEnv(mainPath, profileName, baseEnv = process.env, options = {}) {
  const normalized = normalizeProfileName(profileName);
  const profileIndex = getProfileIndex(normalized, options.profileIndex);
  return {
    ...baseEnv,
    BOT_PROFILE: normalized,
    BOT_PROFILE_INDEX: String(profileIndex),
    BOT_PROFILE_ROOT: getProfileRoot(mainPath, normalized),
    BOT_RUNTIME_ROOT: getRuntimeRoot(mainPath, normalized),
    FCA_PORT: String(getProfileInternalPort(normalized, profileIndex))
  };
}

module.exports = {
  DEFAULT_PROFILE,
  buildProfileEnv,
  ensureProfileDirectories,
  getProfileIndex,
  getProfileInternalPort,
  getLogsRoot,
  getManifestPath,
  getProfileRoot,
  getProfilesRoot,
  getRuntimeRoot,
  isDefaultProfile,
  loadProfileManifest,
  normalizeProfileName,
  resolveLaunchProfiles,
  resolveProfilePath
};
