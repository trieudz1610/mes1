const axios = require("axios");
const cheerio = require("cheerio");
const fs = require("fs-extra");
const path = require("path");
const { pipeline } = require("stream/promises");

const CACHE_DIR = path.join(__dirname, "cache");
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

module.exports.config = {
  name: "atdtiktok",
  version: "3.0.0",
  hasPermssion: 0,
  credits: "vtr remake",
  description: "Tự động tải link TikTok và SoundCloud",
  commandCategory: "Tiện ích",
  usages: [],
  cooldowns: 3,
  dependencies: {
    axios: "",
    cheerio: "",
    "fs-extra": ""
  }
};

module.exports.run = () => {};

module.exports.handleEvent = async function ({ api, event }) {
  const matched = getMatchedSource(event);
  if (!matched) return;

  const allowSelfListen = global.config?.FCAOption?.selfListen === true;
  if (String(event.senderID) === String(api.getCurrentUserID()) && !allowSelfListen) return;

  try {
    fs.ensureDirSync(CACHE_DIR);

    switch (matched.type) {
      case "tiktok":
        return await handleTikTok({ api, event, url: matched.url, shareAttachment: matched.attachment });
      case "soundcloud":
        return await handleSoundCloud({ api, event, url: matched.url });
      default:
        return;
    }
  } catch (error) {
    console.error(`[${module.exports.config.name}] ${matched.type}:`, error.message);
  }
};

module.exports.handleReaction = async function ({ api, event, handleReaction }) {
  if (event.reaction !== "😼") return;
  if (!handleReaction || handleReaction.name !== module.exports.config.name) return;
  if (String(event.userID) !== String(handleReaction.author)) return;
  if (!handleReaction.data || handleReaction.data.type !== "tiktokMusic") return;

  const cleanupPaths = [];
  try {
    const musicPath = await downloadToFile(handleReaction.data.url, "mp3");
    cleanupPaths.push(musicPath);

    const musicInfo = handleReaction.data.info || {};
    return api.sendMessage({
      body: [
        "==== [ MUSIC TIKTOK ] ====",
        `ID: ${musicInfo.id || "Unknown"}`,
        `Title: ${musicInfo.title || "Unknown"}`,
        `Link: ${musicInfo.play || handleReaction.data.url}`,
        `Duration: ${musicInfo.duration || "Unknown"}`
      ].join("\n"),
      attachment: fs.createReadStream(musicPath)
    }, event.threadID, () => cleanupFiles(cleanupPaths), event.messageID);
  } catch (error) {
    cleanupFiles(cleanupPaths);
    return api.sendMessage("Không thể tải nhạc TikTok lúc này.", event.threadID, event.messageID);
  }
};

function getMatchedUrl(text) {
  const patterns = [
    {
      type: "tiktok",
      regex: /https?:\/\/(?:www\.|vm\.|vt\.|m\.|v\.)?(?:tiktok\.com|douyin\.com)\/[^\s<>"']+/i
    },
    {
      type: "soundcloud",
      regex: /https?:\/\/(?:m\.)?soundcloud\.com\/[^\s<>"']+/i
    }
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern.regex);
    if (match) {
      return {
        type: pattern.type,
        url: normalizeUrl(match[0])
      };
    }
  }

  return null;
}

function normalizeUrl(url) {
  return url.replace(/[)>.,!?]+$/g, "");
}

function getMatchedSource(event) {
  const candidates = [];
  const body = typeof event.body === "string" ? event.body : "";

  if (body.trim()) {
    candidates.push({ text: body, attachment: null });
  }

  if (Array.isArray(event.attachments)) {
    for (const attachment of event.attachments) {
      for (const value of [attachment?.url, attachment?.facebookUrl]) {
        if (typeof value === "string" && /^https?:\/\//i.test(value)) {
          candidates.push({ text: value, attachment });
        }
      }
    }
  }

  for (const candidate of candidates) {
    const matched = getMatchedUrl(candidate.text);
    if (matched) {
      return {
        ...matched,
        attachment: candidate.attachment
      };
    }
  }

  return null;
}

async function handleTikTok({ api, event, url, shareAttachment }) {
  const cleanupPaths = [];
  try {
    const sourceUrl = await resolveSourceUrl(url);
    let data = null;

    try {
      data = await infoPostTT(sourceUrl);
    } catch (error) {
      if (!shareAttachment?.playableUrl) throw error;
    }

    const imageUrls = extractTikTokImages(data?.images);
    const mediaUrl = data?.play || data?.wmplay || shareAttachment?.playableUrl;
    if (!imageUrls.length && !mediaUrl) {
      throw new Error("Missing TikTok media url");
    }

    const attachmentPaths = [];
    if (imageUrls.length) {
      for (const imageUrl of imageUrls) {
        attachmentPaths.push(await downloadToFile(imageUrl, getExtensionFromUrl(imageUrl, "jpg")));
      }
    } else {
      attachmentPaths.push(await downloadToFile(mediaUrl, "mp4"));
    }
    cleanupPaths.push(...attachmentPaths);

    const attachment = attachmentPaths.map((filePath) => fs.createReadStream(filePath));
    const message = [
      "==== [ AUTO TIKTOK ] ====",
      `Channel: ${data?.author?.nickname || shareAttachment?.source || "Unknown"}`,
      `User ID: ${data?.author?.unique_id || "Unknown"}`,
      `Region: ${data?.region || "Unknown"}`,
      `Title: ${data?.title || shareAttachment?.title || "No title"}`,
      `Likes: ${formatNumber(data?.digg_count)}`,
      `Views: ${formatNumber(data?.play_count)}`,
      `Comments: ${formatNumber(data?.comment_count)}`,
      `Shares: ${formatNumber(data?.share_count)}`,
      `Duration: ${data?.duration ? `${data.duration}s` : formatDurationFromMs(shareAttachment?.duration) || "Unknown"}`,
      `Downloads: ${formatNumber(data?.download_count)}`,
      (data?.music || data?.music_info?.play) ? "Thả 😼 vào tin nhắn này để lấy nhạc MP3" : ""
    ].filter(Boolean).join("\n");

    return api.sendMessage({
      body: message,
      attachment
    }, event.threadID, (error, info) => {
      cleanupFiles(cleanupPaths);
      const musicUrl = data?.music || data?.music_info?.play;
      if (error || !musicUrl) return;

      global.client.handleReaction.push({
        name: module.exports.config.name,
        messageID: info.messageID,
        author: event.senderID,
        data: {
          type: "tiktokMusic",
          url: musicUrl,
          info: data?.music_info || {}
        }
      });
    }, event.messageID);
  } catch (error) {
    cleanupFiles(cleanupPaths);
    console.error(`[${module.exports.config.name}] tiktok:`, error.message);
    return api.sendMessage("Không thể tải link TikTok này lúc này.", event.threadID, event.messageID);
  }
}

async function handleSoundCloud({ api, event, url }) {
  const cleanupPaths = [];
  try {
    const data = await retryOperation(async () => {
      const result = await sclDownload(url);
      if (!result || !result.url) throw new Error("Missing SoundCloud download url");
      return result;
    }, 3, 1200);

    const audioPath = await retryOperation(() => downloadToFile(data.url, "mp3"), 3, 1200);
    cleanupPaths.push(audioPath);

    return api.sendMessage({
      body: [
        "[ SOUNDCLOUD - MP3 ]",
        `Artist: ${data.artist || "Unknown"}`,
        `Title: ${data.title || "Unknown"}`,
        `Duration: ${data.duration || "Unknown"}`,
        `Quality: ${data.quality || "Unknown"}`,
        "Converted to MP3"
      ].join("\n"),
      attachment: fs.createReadStream(audioPath)
    }, event.threadID, () => cleanupFiles(cleanupPaths), event.messageID);
  } catch (error) {
    cleanupFiles(cleanupPaths);
    console.error(`[${module.exports.config.name}] soundcloud:`, error.message);
    return api.sendMessage("Không thể tải nhạc SoundCloud từ link này.", event.threadID, event.messageID);
  }
}

async function infoPostTT(url) {
  const requests = [
    () => axios({
      method: "post",
      url: "https://www.tikwm.com/api/",
      data: { url, hd: 1 },
      headers: {
        "content-type": "application/json",
        "user-agent": USER_AGENT
      }
    }),
    () => axios.post(
      "https://www.tikwm.com/api/",
      new URLSearchParams({ url, hd: "1" }).toString(),
      {
        headers: {
          "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
          "user-agent": USER_AGENT,
          referer: "https://www.tikwm.com/"
        }
      }
    ),
    () => axios.get("https://www.tikwm.com/api/", {
      params: { url, hd: 1 },
      headers: {
        "user-agent": USER_AGENT
      }
    })
  ];

  let lastError;
  for (const request of requests) {
    try {
      const response = await request();
      const data = response.data?.data;
      if (data?.play || data?.wmplay || extractTikTokImages(data?.images).length) {
        return data;
      }
      lastError = new Error(response.data?.msg || "Empty TikTok response");
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error("Unable to fetch TikTok data");
}

async function sclDownload(url) {
  const init = await axios.get("https://soundcloudmp3.org/id", {
    headers: { "user-agent": USER_AGENT }
  });
  const $ = cheerio.load(init.data);
  const token = $("form#conversionForm > input[name=_token]").attr("value");
  const lang = $("form#conversionForm > input[name=lang]").attr("value") || "id";
  if (!token) throw new Error("Missing SoundCloud token");

  const cookieHeader = Array.isArray(init.headers["set-cookie"]) ? init.headers["set-cookie"].join("; ") : init.headers["set-cookie"];
  const conver = await axios.post(
    "https://soundcloudmp3.org/converter",
    new URLSearchParams({ _token: token, lang, url }).toString(),
    {
      headers: {
        cookie: cookieHeader,
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
        "user-agent": USER_AGENT,
        referer: "https://soundcloudmp3.org/id"
      },
      maxRedirects: 0,
      validateStatus: (status) => (status >= 200 && status < 300) || status === 302
    }
  );

  const redirectUrl = conver.headers.location ? new URL(conver.headers.location, "https://soundcloudmp3.org").toString() : null;
  if (!redirectUrl) {
    const $$ = cheerio.load(conver.data);
    return {
      thumb: $$("div.info.clearfix > img").attr("src"),
      title: $$("div.info.clearfix > p:nth-child(2)").text().replace("Title:", "").trim(),
      duration: $$("div.info.clearfix > p:nth-child(3)").text().replace(/Length:|Minutes/gi, "").trim(),
      quality: $$("div.info.clearfix > p:nth-child(4)").text().replace("Quality:", "").trim(),
      artist: $$("div.info.clearfix > p:nth-child(5)").text().replace("Artist:", "").trim(),
      url: $$("a#download-btn").attr("href")
    };
  }

  const page = await axios.get(redirectUrl, {
    headers: {
      cookie: cookieHeader,
      "user-agent": USER_AGENT,
      referer: "https://soundcloudmp3.org/id"
    }
  });

  const html = String(page.data);
  const downloadId = html.match(/const downloadId = (\d+);/)?.[1];
  const csrfToken = html.match(/const csrfToken = '([^']+)'/)?.[1];
  const soundcloudUrl = html.match(/const soundcloudUrl = "([^"]+)";/)?.[1]?.replace(/\\\//g, "/") || url;

  if (!downloadId || !csrfToken) {
    throw new Error("Missing SoundCloud download metadata");
  }

  const fetchTrack = await axios.post(
    "https://soundcloudmp3.org/api/fetch-track",
    new URLSearchParams({
      url: soundcloudUrl,
      download_id: downloadId,
      _token: csrfToken
    }).toString(),
    {
      headers: {
        cookie: cookieHeader,
        "user-agent": USER_AGENT,
        "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
        "x-csrf-token": csrfToken,
        "x-requested-with": "XMLHttpRequest",
        referer: redirectUrl,
        accept: "application/json, text/javascript, */*; q=0.01"
      }
    }
  );

  const track = fetchTrack.data?.track;
  if (!track?.server_url || !track?.download_token_tier1) {
    throw new Error(fetchTrack.data?.message || "Missing SoundCloud track data");
  }

  return {
    thumb: track.image,
    title: track.title,
    duration: track.length,
    quality: "MP3 320kbps",
    artist: track.artist,
    url: `${track.server_url}/api/download/${track.download_token_tier1}`
  };
}

function extractTikTokImages(images) {
  if (!Array.isArray(images)) return [];

  return images.map((item) => {
    if (typeof item === "string") return item;
    if (Array.isArray(item?.url_list) && item.url_list.length) return item.url_list[0];
    if (typeof item?.display_image === "string") return item.display_image;
    if (typeof item?.url === "string") return item.url;
    return null;
  }).filter((item) => typeof item === "string" && /^https?:\/\//i.test(item));
}

function formatDurationFromMs(duration) {
  if (!duration) return null;
  const seconds = Math.round(Number(duration) / 1000);
  return Number.isFinite(seconds) ? `${seconds}s` : null;
}

async function resolveSourceUrl(url) {
  if (!/^https?:\/\//i.test(url)) return url;

  try {
    const response = await axios.get(url, {
      headers: { "user-agent": USER_AGENT },
      maxRedirects: 5,
      timeout: 15000,
      validateStatus: (status) => status >= 200 && status < 400
    });
    return normalizeUrl(response.request?.res?.responseUrl || url);
  } catch {
    return url;
  }
}

async function downloadToFile(url, defaultExtension) {
  fs.ensureDirSync(CACHE_DIR);
  const extension = getExtensionFromUrl(url, defaultExtension);
  const filePath = path.join(CACHE_DIR, `${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`);
  const response = await axios({
    method: "get",
    url,
    responseType: "stream",
    headers: { "user-agent": USER_AGENT }
  });

  await pipeline(response.data, fs.createWriteStream(filePath));
  return filePath;
}

function getExtensionFromUrl(url, fallback) {
  try {
    const pathname = new URL(url).pathname;
    const ext = path.extname(pathname).replace(".", "").toLowerCase();
    return ext || fallback;
  } catch {
    return fallback;
  }
}

function cleanupFiles(paths) {
  for (const filePath of paths) {
    try {
      if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {}
  }
}

function formatNumber(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number.toLocaleString("vi-VN") : "0";
}

async function retryOperation(task, retries = 3, delayMs = 1000) {
  let lastError;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (attempt >= retries) break;
      await delay(delayMs * attempt);
    }
  }

  throw lastError;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

