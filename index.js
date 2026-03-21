const { spawn } = require("child_process");
const axios = require("axios");
const logger = require("./utils/log");
const express = require("express");
const path = require("path");
const chalk = require("chalkercli");
const { loadEnvFiles } = require("./config/runtime");
const { readHealthSnapshot } = require("./includes/services/healthService");
const { buildProfileEnv, resolveLaunchProfiles } = require("./config/profile");
const app = express();

loadEnvFiles(__dirname);

const launchProfiles = resolveLaunchProfiles(__dirname, {
  profileName: process.env.BOT_PROFILE
});
const port = process.env.PORT || 2006;
const moment = require("moment-timezone");
const healthyStates = new Set(["ready", "degraded", "loading-modules", "logging-in", "config-ready", "config-loaded", "starting"]);

const dayMap = {
  Sunday: "Chá»§ Nháº­t",
  Monday: "Thá»© Hai",
  Tuesday: "Thá»© Ba",
  Wednesday: "Thá»© TÆ°",
  Thursday: "Thá»© NÄƒm",
  Friday: "Thá»© SÃ¡u",
  Saturday: "Thá»© Báº£y"
};

const now = moment.tz("Asia/Ho_Chi_Minh");
const gio = now.format("HH:mm:ss || D/MM/YYYY");
const thu = dayMap[now.format("dddd")] || now.format("dddd");

console.log(`            HÃ´m nay lÃ : ${thu} ChÃºc báº¡n cÃ³ má»™t ngÃ y vui váº»\n`);

function getProfileSnapshot(profileName) {
  return readHealthSnapshot(__dirname, { profileName });
}

function buildMultiHealthPayload() {
  const profiles = launchProfiles.map((profile) => {
    const snapshot = getProfileSnapshot(profile.name);
    return {
      name: profile.name,
      label: profile.label,
      status: snapshot?.status || "starting",
      snapshot
    };
  });

  const readyProfiles = profiles.filter((item) => item.status === "ready").length;
  const degradedProfiles = profiles.filter((item) => item.status === "degraded").length;
  const failedProfiles = profiles.filter((item) => !healthyStates.has(item.status)).length;
  const overallStatus = failedProfiles > 0
    ? "degraded"
    : degradedProfiles > 0
      ? "degraded"
      : readyProfiles === profiles.length
        ? "ready"
        : "starting";

  return {
    status: overallStatus,
    generatedAt: new Date().toISOString(),
    totalProfiles: profiles.length,
    readyProfiles,
    degradedProfiles,
    failedProfiles,
    profiles
  };
}

app.get("/", function (req, res) {
  res.sendFile(path.join(__dirname, "/index.html"));
});

app.get("/healthz", function (req, res) {
  if (launchProfiles.length === 1) {
    const snapshot = getProfileSnapshot(launchProfiles[0].name);

    if (!snapshot) {
      return res.status(503).json({
        status: "starting",
        generatedAt: new Date().toISOString(),
        profile: launchProfiles[0].name
      });
    }

    return res.status(healthyStates.has(snapshot.status) ? 200 : 503).json(snapshot);
  }

  const payload = buildMultiHealthPayload();
  return res.status(payload.failedProfiles > 0 ? 503 : 200).json(payload);
});

app.get("/healthz/:profile", function (req, res) {
  const requestedProfile = String(req.params.profile || "").trim().toLowerCase();
  const profile = launchProfiles.find((item) => item.name === requestedProfile);
  if (!profile) {
    return res.status(404).json({
      status: "not-found",
      generatedAt: new Date().toISOString(),
      profile: requestedProfile
    });
  }

  const snapshot = getProfileSnapshot(profile.name);
  if (!snapshot) {
    return res.status(503).json({
      status: "starting",
      generatedAt: new Date().toISOString(),
      profile: profile.name
    });
  }

  return res.status(healthyStates.has(snapshot.status) ? 200 : 503).json(snapshot);
});

app.listen(port);
logger.writeRestartEvent(`HTTP server listening on port ${port}`, { scope: "HTTP" });
console.log(`MÃ¡y chá»§ báº¯t Ä‘áº§u táº¡i http://localhost:${port} vÃ o lÃºc:${gio}\n\n`);

logger("", "Facebook");

const rainbow = chalk.rainbow(`\n           vtr remake       ã€Ž=== vtr remake ===ã€\n\n`).stop();
rainbow.render();
console.log(rainbow.frame());
logger("Your version is the latest!", "UPDATE");

function startBot(profile, profileIndex, message) {
  const profileTag = `[${profile.name}]`;
  if (message) logger(`${profileTag} ${message}`, "BOT ÄANG KHá»žI Äá»˜NG");

  logger.writeRestartEvent(`${profileTag} ${message || "Starting bot worker"}`, { scope: "SUPERVISOR" });
  const child = spawn("node", ["--trace-warnings", "--async-stack-traces", "main.js"], {
    cwd: __dirname,
    stdio: "inherit",
    env: buildProfileEnv(__dirname, profile.name, process.env, { profileIndex })
  });
  logger.writeRestartEvent(`${profileTag} Spawned bot worker pid=${child.pid}`, { scope: "SUPERVISOR" });

  child.on("close", async (codeExit) => {
    const exitCode = String(codeExit);
    logger.writeRestartEvent(`${profileTag} Bot worker pid=${child.pid} exited with code ${exitCode}`, { scope: "SUPERVISOR" });
    if (codeExit === 1) return startBot(profile, profileIndex, "BOT RESTARTING!!!");
    if (exitCode.indexOf("2") === 0) {
      await new Promise((resolve) => setTimeout(resolve, parseInt(exitCode.replace("2", ""), 10) * 1000));
      startBot(profile, profileIndex, "Bot has been activated please wait a moment!!!");
    }
  });

  child.on("error", function (error) {
    logger.writeCrashReport("supervisor-child", error, {
      childPid: child.pid,
      profile: profile.name
    });
    logger(`${profileTag} An error occurred: ${JSON.stringify(error)}`, "[ Starting ]");
  });
}

axios.get("https://raw.githubusercontent.com/tandung1/Bot12/main/package.json").catch(() => { });

setTimeout(async function () {
  rainbow.render();
  console.log(rainbow.frame());
  logger(`Báº¯t Ä‘áº§u load source code (${launchProfiles.length} profile)`, "LOAD");
  launchProfiles.forEach((profile, index) => startBot(profile, index));
}, 70);
