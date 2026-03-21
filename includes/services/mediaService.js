const fs = require("fs");
const path = require("path");
const { requestStream } = require("./requestQueue");

const mediaContentTypeMap = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/bmp": ".bmp",
  "image/tiff": ".tiff",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "audio/mpeg": ".mp3",
  "audio/mp3": ".mp3",
  "audio/mp4": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "audio/ogg": ".ogg"
};

const supportedMediaExtensions = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".bmp",
  ".tiff",
  ".mp4",
  ".webm",
  ".mov",
  ".mp3",
  ".m4a",
  ".wav",
  ".ogg"
]);

const randomMediaJsonAliasMap = {
  "6mui": ["mui"],
  anime: ["anime1"],
  boy: ["mui"],
  gai: ["gaivip"],
  loli: ["loil"],
  vdanime: ["mp4anime"]
};

function normalizeLookupKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\u0111\u0110]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shuffleArray(items) {
  const result = [...items];

  for (let index = result.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[randomIndex]] = [result[randomIndex], result[index]];
  }

  return result;
}

function buildMediaRequestHeaders(mediaUrl) {
  let referer = "https://www.google.com/";

  try {
    const parsedUrl = new URL(mediaUrl);
    referer = parsedUrl.hostname.includes("postimg.cc")
      ? "https://postimg.cc/"
      : `${parsedUrl.protocol}//${parsedUrl.host}/`;
  } catch {}

  return {
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
    accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
    "accept-language": "vi,en-US;q=0.9,en;q=0.8",
    referer,
    pragma: "no-cache",
    "cache-control": "no-cache"
  };
}

function getMediaDirectory(mainPath = global.client?.mainPath || process.cwd()) {
  return path.join(mainPath, "img");
}

function findMediaJsonFile(candidateNames = [], options = {}) {
  const mediaDir = getMediaDirectory(options.mainPath);
  if (!fs.existsSync(mediaDir)) return null;

  const mediaFiles = fs
    .readdirSync(mediaDir)
    .filter((fileName) => path.extname(fileName).toLowerCase() === ".json");

  const normalizedCandidates = candidateNames
    .filter(Boolean)
    .map((candidateName) => normalizeLookupKey(candidateName));

  for (const candidateName of normalizedCandidates) {
    const matchedMediaFile = mediaFiles.find(
      (fileName) => normalizeLookupKey(path.basename(fileName, ".json")) === candidateName
    );

    if (matchedMediaFile) {
      return {
        mediaDir,
        fileName: matchedMediaFile,
        filePath: path.join(mediaDir, matchedMediaFile)
      };
    }
  }

  return null;
}

function getMediaExtensionFromUrl(url) {
  try {
    const pathname = new URL(url).pathname || "";
    const extension = path.extname(pathname).toLowerCase();
    return supportedMediaExtensions.has(extension) ? extension : "";
  } catch {
    return "";
  }
}

function getMediaExtensionFromContentType(contentType) {
  const normalizedContentType = String(contentType || "").split(";")[0].trim().toLowerCase();
  return mediaContentTypeMap[normalizedContentType] || "";
}

function isLikelyMediaResponse(contentType, url) {
  const normalizedContentType = String(contentType || "").split(";")[0].trim().toLowerCase();
  if (
    normalizedContentType.startsWith("image/") ||
    normalizedContentType.startsWith("video/") ||
    normalizedContentType.startsWith("audio/")
  ) {
    return true;
  }

  return Boolean(getMediaExtensionFromUrl(url));
}

function loadMediaPool(matchedMedia, commandName) {
  let mediaList;

  try {
    mediaList = JSON.parse(fs.readFileSync(matchedMedia.filePath, "utf8"));
  } catch {
    throw new Error(`File ${commandName}.json khong doc duoc`);
  }

  if (!Array.isArray(mediaList) || mediaList.length === 0) {
    throw new Error(`File ${commandName}.json dang rong`);
  }

  const mediaPool = mediaList
    .filter((item) => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => /^https?:\/\//i.test(item));

  if (!mediaPool.length) {
    throw new Error(`File ${commandName}.json khong co link hop le`);
  }

  return mediaPool;
}

async function downloadRandomMediaFromJson({ commandName, aliases = [], maxCandidates = 5, mainPath }) {
  const matchedMedia = findMediaJsonFile([commandName, ...aliases], { mainPath });
  if (!matchedMedia) return null;

  const mediaPool = loadMediaPool(matchedMedia, commandName);
  const cacheDir = path.join(mainPath || global.client.mainPath, "modules", "commands", "cache");
  const safeCommandName = path.basename(matchedMedia.fileName, ".json").replace(/[^a-z0-9_-]/gi, "_");
  const mediaCandidates = shuffleArray(mediaPool).slice(0, Math.min(mediaPool.length, maxCandidates));

  let lastError = null;

  fs.mkdirSync(cacheDir, { recursive: true });

  for (const mediaUrl of mediaCandidates) {
    let tempFilePath = "";

    try {
      const response = await requestStream({
        method: "GET",
        url: mediaUrl,
        maxRedirects: 5,
        headers: buildMediaRequestHeaders(mediaUrl)
      }, {
        label: `media:${safeCommandName}`,
        service: "media",
        timeout: 20000,
        failOnStatus: false
      });

      if (response.status === 429) {
        throw new Error("Nguon anh dang bi rate-limit (429)");
      }

      if (response.status < 200 || response.status >= 300) {
        throw new Error(`Khong tai duoc media (${response.status})`);
      }

      const contentType = response.headers["content-type"];
      if (!isLikelyMediaResponse(contentType, mediaUrl)) {
        throw new Error("Link khong tra ve media hop le");
      }

      const fileExtension =
        getMediaExtensionFromContentType(contentType) ||
        getMediaExtensionFromUrl(mediaUrl);

      if (!fileExtension) {
        throw new Error("Khong xac dinh duoc dinh dang media");
      }

      tempFilePath = path.join(
        cacheDir,
        `dynamic_${safeCommandName}_${Date.now()}_${Math.floor(Math.random() * 10000)}${fileExtension}`
      );

      await new Promise((resolve, reject) => {
        const writer = fs.createWriteStream(tempFilePath);

        response.data.pipe(writer);
        response.data.on("error", reject);
        writer.on("error", reject);
        writer.on("finish", resolve);
      });

      return {
        matchedMedia,
        mediaUrl,
        tempFilePath
      };
    } catch (error) {
      lastError = error;
      if (tempFilePath && fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
    }

    await sleep(350);
  }

  throw lastError || new Error("Khong gui duoc media");
}

async function sendRandomMediaFromJson({ api, event, commandName, aliases = [], body }) {
  const downloadResult = await downloadRandomMediaFromJson({
    commandName,
    aliases,
    mainPath: global.client.mainPath
  });

  if (!downloadResult) return false;

  let sendError = null;

  try {
    for (let sendAttempt = 0; sendAttempt < 3; sendAttempt += 1) {
      try {
        await new Promise((resolve, reject) => {
          api.sendMessage(
            {
              body,
              attachment: fs.createReadStream(downloadResult.tempFilePath)
            },
            event.threadID,
            (error) => {
              if (error) return reject(error);
              return resolve();
            },
            event.messageID
          );
        });

        return true;
      } catch (error) {
        sendError = error;
        const errorMessage = String(error?.message || error || "");
        if (!errorMessage.includes("429") || sendAttempt === 2) break;
        await sleep(1200 * (sendAttempt + 1));
      }
    }

    throw sendError || new Error("Khong gui duoc attachment");
  } finally {
    if (downloadResult.tempFilePath && fs.existsSync(downloadResult.tempFilePath)) {
      fs.unlinkSync(downloadResult.tempFilePath);
    }
  }
}

module.exports = {
  downloadRandomMediaFromJson,
  findMediaJsonFile,
  loadMediaPool,
  normalizeLookupKey,
  randomMediaJsonAliasMap,
  sendRandomMediaFromJson
};
