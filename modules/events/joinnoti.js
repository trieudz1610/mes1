const path = require("path");
const fs = require("fs");
const { readFileSync, ensureDirSync, unlink } = require("fs-extra");
const axios = require("axios");
const { Jimp } = require("jimp");
const moment = require("moment-timezone");

const CACHE_DIR = path.join(__dirname, "cache");
const PUREIMAGE_MODULE_PATH = path.join(__dirname, "..", "..", "..", "unicode-renderer", "node_modules", "pureimage");
const WINDOWS_DIR = process.env.SystemRoot || "C:\\Windows";
const WINDOWS_FONT_DIR = path.join(WINDOWS_DIR, "Fonts");
const FONT_FAMILY_REGULAR = "WelcomeRegular";
const FONT_FAMILY_BOLD = "WelcomeBold";
const FONT_FAMILY_LIGHT = "WelcomeLight";
const FACEBOOK_GRAPH_TOKEN = "6628568379|c1e620fa708a1d5696fb991c1bde5662";

let pureImageModule = null;
let rendererReady = false;
let rendererDisabled = false;

module.exports.config = {
    name: "joinNoti",
    eventType: ["log:subscribe"],
    version: "2.3.0",
    credits: "vtr remake",
    description: "Welcome card n\u1ec1n v\u0169 tr\u1ee5 v\u1edbi font Unicode"
};

function normalizeText(value) {
    return String(value || "").normalize("NFC").trim();
}

function hashString(input) {
    let hash = 2166136261;
    const text = String(input || "welcome-space");
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function createRandom(seed) {
    return function () {
        seed += 0x6D2B79F5;
        let t = seed;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function pickExistingPath(paths) {
    return paths.find(item => item && fs.existsSync(item)) || null;
}

function ensureTextRenderer() {
    if (rendererDisabled) return null;
    if (rendererReady && pureImageModule) return pureImageModule;

    try {
        pureImageModule = require(PUREIMAGE_MODULE_PATH);
    } catch (error) {
        rendererDisabled = true;
        return null;
    }

    const regularFontPath = pickExistingPath([
        path.join(WINDOWS_FONT_DIR, "segoeui.ttf"),
        path.join(WINDOWS_FONT_DIR, "arial.ttf")
    ]);
    const boldFontPath = pickExistingPath([
        path.join(WINDOWS_FONT_DIR, "segoeuib.ttf"),
        path.join(WINDOWS_FONT_DIR, "arialbd.ttf"),
        regularFontPath
    ]);
    const lightFontPath = pickExistingPath([
        path.join(WINDOWS_FONT_DIR, "segoeuil.ttf"),
        regularFontPath
    ]);

    if (!regularFontPath) {
        rendererDisabled = true;
        return null;
    }

    try {
        pureImageModule.registerFont(regularFontPath, FONT_FAMILY_REGULAR).loadSync();
        pureImageModule.registerFont(boldFontPath || regularFontPath, FONT_FAMILY_BOLD).loadSync();
        pureImageModule.registerFont(lightFontPath || regularFontPath, FONT_FAMILY_LIGHT).loadSync();
        rendererReady = true;
    } catch (error) {
        rendererDisabled = true;
        pureImageModule = null;
        return null;
    }

    return pureImageModule;
}

function blendPixel(image, x, y, color, alpha) {
    if (x < 0 || y < 0 || x >= image.bitmap.width || y >= image.bitmap.height || alpha <= 0) return;
    const idx = (image.bitmap.width * y + x) << 2;
    const mix = Math.max(0, Math.min(1, alpha / 255));
    image.bitmap.data[idx + 0] = Math.min(255, image.bitmap.data[idx + 0] + color.r * mix);
    image.bitmap.data[idx + 1] = Math.min(255, image.bitmap.data[idx + 1] + color.g * mix);
    image.bitmap.data[idx + 2] = Math.min(255, image.bitmap.data[idx + 2] + color.b * mix);
    image.bitmap.data[idx + 3] = 255;
}

function createRoundedPanel(width, height, radius, color) {
    const panel = new Jimp({ width, height, color: 0x00000000 });
    const corner = radius * radius;
    const r = (color >> 24) & 255;
    const g = (color >> 16) & 255;
    const b = (color >> 8) & 255;
    const a = color & 255;

    panel.scan(0, 0, width, height, function (x, y, idx) {
        const left = x < radius;
        const right = x >= width - radius;
        const top = y < radius;
        const bottom = y >= height - radius;

        let inside = true;
        if (left && top) inside = ((x - radius) ** 2 + (y - radius) ** 2) <= corner;
        else if (right && top) inside = ((x - (width - radius - 1)) ** 2 + (y - radius) ** 2) <= corner;
        else if (left && bottom) inside = ((x - radius) ** 2 + (y - (height - radius - 1)) ** 2) <= corner;
        else if (right && bottom) inside = ((x - (width - radius - 1)) ** 2 + (y - (height - radius - 1)) ** 2) <= corner;

        this.bitmap.data[idx + 0] = inside ? r : 0;
        this.bitmap.data[idx + 1] = inside ? g : 0;
        this.bitmap.data[idx + 2] = inside ? b : 0;
        this.bitmap.data[idx + 3] = inside ? a : 0;
    });

    return panel;
}

function drawGlow(image, cx, cy, radius, color, intensity = 1, power = 1.8) {
    const minX = Math.max(0, Math.floor(cx - radius));
    const maxX = Math.min(image.bitmap.width - 1, Math.ceil(cx + radius));
    const minY = Math.max(0, Math.floor(cy - radius));
    const maxY = Math.min(image.bitmap.height - 1, Math.ceil(cy + radius));

    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            const dist = Math.hypot(x - cx, y - cy);
            if (dist > radius) continue;
            const falloff = Math.pow(1 - (dist / radius), power) * intensity;
            blendPixel(image, x, y, color, Math.floor(falloff * 255));
        }
    }
}

function drawStar(image, x, y, size, color) {
    drawGlow(image, x, y, size * 4, color, size === 1 ? 0.18 : 0.28, 2.2);
    blendPixel(image, x, y, color, 255);

    for (let step = 1; step <= size * 2 + 1; step++) {
        const alpha = Math.max(35, Math.floor(220 / (step + 0.5)));
        blendPixel(image, x + step, y, color, alpha);
        blendPixel(image, x - step, y, color, alpha);
        blendPixel(image, x, y + step, color, alpha);
        blendPixel(image, x, y - step, color, alpha);
        if (size > 1) {
            blendPixel(image, x + step, y + step, color, Math.floor(alpha * 0.45));
            blendPixel(image, x - step, y - step, color, Math.floor(alpha * 0.45));
            blendPixel(image, x + step, y - step, color, Math.floor(alpha * 0.45));
            blendPixel(image, x - step, y + step, color, Math.floor(alpha * 0.45));
        }
    }
}

function createSpaceBackground(width, height, seedSource) {
    const rand = createRandom(hashString(seedSource));
    const image = new Jimp({ width, height, color: 0x060b1aff });

    image.scan(0, 0, width, height, function (x, y, idx) {
        const t = y / Math.max(height - 1, 1);
        const nx = x / Math.max(width - 1, 1);
        const wave = Math.sin(nx * Math.PI * 2.25 + t * 4.2) * 0.5 + 0.5;
        const r = Math.round(4 + 8 * (1 - t) + 4 * wave);
        const g = Math.round(8 + 14 * (1 - t * 0.8) + 6 * wave);
        const b = Math.round(20 + 52 * (1 - t * 0.55) + 12 * wave);

        this.bitmap.data[idx + 0] = r;
        this.bitmap.data[idx + 1] = g;
        this.bitmap.data[idx + 2] = b;
        this.bitmap.data[idx + 3] = 255;
    });

    const nebulaPalette = [
        { r: 66, g: 141, b: 255 },
        { r: 160, g: 89, b: 255 },
        { r: 64, g: 222, b: 255 },
        { r: 255, g: 127, b: 193 },
        { r: 143, g: 255, b: 225 }
    ];

    for (let i = 0; i < 6; i++) {
        const color = nebulaPalette[i % nebulaPalette.length];
        drawGlow(
            image,
            Math.floor(rand() * width),
            Math.floor(rand() * height * 0.82),
            140 + Math.floor(rand() * 230),
            color,
            0.08 + rand() * 0.09,
            2.3
        );
    }

    for (let i = 0; i < 900; i++) {
        const x = Math.floor(rand() * width);
        const y = Math.floor(rand() * height);
        const brightness = 120 + Math.floor(rand() * 135);
        const color = rand() > 0.72
            ? { r: brightness - 15, g: brightness, b: 255 }
            : { r: brightness, g: brightness, b: brightness };
        blendPixel(image, x, y, color, 220);
    }

    for (let i = 0; i < 65; i++) {
        const size = rand() > 0.9 ? 3 : (rand() > 0.45 ? 2 : 1);
        const twinkle = [
            { r: 255, g: 255, b: 255 },
            { r: 202, g: 233, b: 255 },
            { r: 196, g: 255, b: 240 }
        ][Math.floor(rand() * 3)];
        drawStar(image, Math.floor(rand() * width), Math.floor(rand() * height), size, twinkle);
    }

    image.scan(0, 0, width, height, function (x, y, idx) {
        const dx = (x - width / 2) / (width / 2);
        const dy = (y - height / 2) / (height / 2);
        const vignette = Math.min(1, Math.sqrt(dx * dx + dy * dy));
        const shade = 1 - vignette * 0.42;
        this.bitmap.data[idx + 0] = Math.max(0, Math.floor(this.bitmap.data[idx + 0] * shade));
        this.bitmap.data[idx + 1] = Math.max(0, Math.floor(this.bitmap.data[idx + 1] * shade));
        this.bitmap.data[idx + 2] = Math.max(0, Math.floor(this.bitmap.data[idx + 2] * shade));
    });

    return image;
}

async function readImage(url) {
    if (!url) return null;
    const response = await axios.get(url, {
        responseType: "arraybuffer",
        timeout: 20000,
        headers: {
            "User-Agent": "Mozilla/5.0",
            "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8"
        }
    });
    return Jimp.read(Buffer.from(response.data));
}

function pushAvatarUrl(list, value) {
    if (typeof value !== "string") return;
    const url = value.trim();
    if (!/^https?:\/\//i.test(url)) return;
    if (!list.includes(url)) list.push(url);
}

async function getAvatarImage({ api, userID, threadInfo }) {
    const avatarUrls = [];

    const threadUserInfo = Array.isArray(threadInfo?.userInfo)
        ? threadInfo.userInfo.find((user) => String(user.id) === String(userID))
        : null;

    pushAvatarUrl(avatarUrls, threadUserInfo?.thumbSrc);

    try {
        const userInfo = await api.getUserInfo(userID);
        const user = userInfo?.[userID] || userInfo?.[String(userID)];
        pushAvatarUrl(avatarUrls, user?.thumbSrc);
    } catch (error) {}

    pushAvatarUrl(
        avatarUrls,
        `https://graph.facebook.com/${userID}/picture?height=1500&width=1500&access_token=${encodeURIComponent(FACEBOOK_GRAPH_TOKEN)}`
    );
    pushAvatarUrl(
        avatarUrls,
        `https://graph.facebook.com/${userID}/picture?width=720&height=720&access_token=${encodeURIComponent(FACEBOOK_GRAPH_TOKEN)}`
    );
    pushAvatarUrl(avatarUrls, `https://graph.facebook.com/${userID}/picture?width=720&height=720`);

    for (const avatarUrl of avatarUrls) {
        try {
            return await readImage(avatarUrl);
        } catch (error) {}
    }

    return new Jimp({ width: 260, height: 260, color: 0x69d8ffff });
}

function buildNameSegments(text) {
    const palette = ["#86FFF6", "#B7C3FF", "#FFD0F1", "#C6FFAF"];
    const words = normalizeText(text).split(/\s+/).filter(Boolean);

    if (words.length > 1) {
        return words.map((word, index) => ({
            text: `${word}${index < words.length - 1 ? " " : ""}`,
            color: palette[index % palette.length]
        }));
    }

    const one = text || "Member";
    const first = Math.max(1, Math.ceil(one.length / 3));
    const second = Math.max(first + 1, Math.ceil(one.length * 2 / 3));
    return [
        { text: one.slice(0, first), color: palette[0] },
        { text: one.slice(first, second), color: palette[1] },
        { text: one.slice(second), color: palette[2] }
    ].filter(item => item.text);
}

function cleanupNow(...paths) {
    for (const filePath of paths) {
        if (!filePath || !fs.existsSync(filePath)) continue;
        try {
            fs.unlinkSync(filePath);
        } catch (error) {}
    }
}

function cleanupLater(...paths) {
    const timer = setTimeout(() => {
        for (const filePath of paths) unlink(filePath, () => {});
    }, 60 * 1000);
    if (typeof timer.unref === "function") timer.unref();
}

function measureWidth(ctx, font, text) {
    ctx.font = font;
    return ctx.measureText(text || "").width;
}

function fitText(ctx, font, text, maxWidth) {
    const safeText = normalizeText(text);
    if (!safeText) return "";
    if (measureWidth(ctx, font, safeText) <= maxWidth) return safeText;

    const chars = Array.from(safeText);
    while (chars.length > 1 && measureWidth(ctx, font, `${chars.join("")}...`) > maxWidth) chars.pop();
    return `${chars.join("").trimEnd()}...`;
}

function drawShadowText(ctx, text, x, y, font, color, shadowColor = "rgba(0, 0, 0, 0.72)", offset = 2) {
    if (!text) return;
    ctx.font = font;
    ctx.fillStyle = shadowColor;
    ctx.fillText(text, x + offset, y + offset);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

function drawSegmentedText(ctx, segments, x, y, font) {
    let currentX = x;
    for (const segment of segments) {
        drawShadowText(ctx, segment.text, currentX, y, font, segment.color);
        currentX += measureWidth(ctx, font, segment.text);
    }
}

async function renderWelcomeText(basePath, outputPath, payload) {
    const PImage = ensureTextRenderer();
    if (!PImage) return false;

    try {
        const image = await PImage.decodePNGFromStream(fs.createReadStream(basePath));
        const ctx = image.getContext("2d");
        ctx.textBaseline = "alphabetic";

        const titleFont = `54pt "${FONT_FAMILY_LIGHT}"`;
        const nameFont = `54pt "${FONT_FAMILY_BOLD}"`;
        const lineFont = `26pt "${FONT_FAMILY_BOLD}"`;
        const metaFont = `14pt "${FONT_FAMILY_REGULAR}"`;

        const textX = 320;
        const textMaxWidth = 845;
        const titleY = 294;
        const memberY = 368;
        const wishY = 430;
        const authorY = 488;
        const metaY = 532;

        const prefixWidth = measureWidth(ctx, titleFont, payload.welcomePrefix);
        const safeName = fitText(ctx, nameFont, payload.displayName, Math.max(150, textMaxWidth - prefixWidth));
        const safeMemberPrefix = fitText(ctx, lineFont, payload.memberPrefix, Math.max(150, textMaxWidth * 0.65));
        const memberGap = 14;
        const memberPrefixWidth = measureWidth(ctx, lineFont, safeMemberPrefix);
        const safeThread = fitText(ctx, lineFont, payload.threadName, Math.max(150, textMaxWidth - memberPrefixWidth - memberGap));
        const safeWish = fitText(ctx, lineFont, payload.wishLine, textMaxWidth);
        const safeAuthor = fitText(ctx, lineFont, payload.authorLine, textMaxWidth);
        const safeMeta = fitText(ctx, metaFont, payload.metaLine, textMaxWidth);

        drawShadowText(ctx, payload.welcomePrefix, textX, titleY, titleFont, "#FFFFFF");
        drawSegmentedText(ctx, buildNameSegments(safeName), textX + prefixWidth, titleY, nameFont);

        ctx.strokeStyle = "rgba(134, 243, 255, 0.85)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(textX + 2, 320);
        ctx.lineTo(textX + textMaxWidth - 2, 320);
        ctx.stroke();

        drawShadowText(ctx, safeMemberPrefix, textX, memberY, lineFont, "#ACEBFF");
        drawShadowText(ctx, safeThread, textX + memberPrefixWidth + memberGap, memberY, lineFont, "#89EEFF");
        drawShadowText(ctx, safeWish, textX, wishY, lineFont, "#C7FF9F");
        drawShadowText(ctx, safeAuthor, textX, authorY, lineFont, "#A8EDFF");
        drawShadowText(ctx, safeMeta, textX, metaY, metaFont, "rgba(230, 245, 255, 0.78)");
        drawShadowText(ctx, "STAR WELCOME", 1054, 226, metaFont, "rgba(221, 238, 255, 0.82)", "rgba(0, 0, 0, 0.45)", 1);

        await PImage.encodePNGToStream(image, fs.createWriteStream(outputPath));
        return fs.existsSync(outputPath);
    } catch (error) {
        cleanupNow(outputPath);
        return false;
    }
}

async function createWelcomeCard({ api, threadID, threadInfo, nameArray, authorName, firstUserID }) {
    ensureDirSync(CACHE_DIR);

    const width = 1280;
    const height = 720;
    const panelWidth = 1190;
    const panelHeight = 360;
    const panelX = 45;
    const panelY = 188;
    const avatarSize = 200;
    const avatarX = 78;
    const avatarY = 268;

    const base = createSpaceBackground(width, height, `${threadID}-space-welcome`);

    drawGlow(base, width * 0.16, height * 0.2, 190, { r: 99, g: 221, b: 255 }, 0.08, 2.2);
    drawGlow(base, width * 0.82, height * 0.22, 230, { r: 189, g: 112, b: 255 }, 0.08, 2.1);
    drawGlow(base, width * 0.76, height * 0.86, 260, { r: 89, g: 116, b: 255 }, 0.06, 2.3);

    const panelShadow = createRoundedPanel(panelWidth + 18, panelHeight + 18, 42, 0x0000009f);
    panelShadow.blur(16);
    base.composite(panelShadow, panelX - 9, panelY + 10);

    const panel = createRoundedPanel(panelWidth, panelHeight, 38, 0x07090fd9);
    base.composite(panel, panelX, panelY);

    const panelBorder = createRoundedPanel(panelWidth, panelHeight, 38, 0xffffff12);
    base.composite(panelBorder, panelX, panelY);

    const panelHighlight = createRoundedPanel(panelWidth - 24, 74, 26, 0xffffff10);
    panelHighlight.blur(8).opacity(0.55);
    base.composite(panelHighlight, panelX + 12, panelY + 8);

    const avatarGlow = new Jimp({ width: avatarSize + 90, height: avatarSize + 90, color: 0x00000000 });
    drawGlow(avatarGlow, (avatarSize + 90) / 2, (avatarSize + 90) / 2, avatarSize / 2 + 30, { r: 255, g: 255, b: 255 }, 0.35, 2);
    drawGlow(avatarGlow, (avatarSize + 90) / 2, (avatarSize + 90) / 2, avatarSize / 2 + 38, { r: 110, g: 232, b: 255 }, 0.22, 2.1);
    avatarGlow.blur(18);
    base.composite(avatarGlow, avatarX - 45, avatarY - 45);

    const borderOuter = new Jimp({ width: avatarSize + 22, height: avatarSize + 22, color: 0xffffffff }).circle();
    const borderInner = new Jimp({ width: avatarSize + 10, height: avatarSize + 10, color: 0xa5f3fcff }).circle();
    borderInner.opacity(0.6);
    base.composite(borderOuter, avatarX - 11, avatarY - 11);
    base.composite(borderInner, avatarX - 5, avatarY - 5);

    const avatar = await getAvatarImage({ api, userID: firstUserID, threadInfo });
    avatar.cover({ w: avatarSize, h: avatarSize }).circle();
    base.composite(avatar, avatarX, avatarY);

    const basePath = path.join(CACHE_DIR, `welcome-base-${threadID}-${Date.now()}.png`);
    const outputPath = path.join(CACHE_DIR, `welcome-${threadID}-${Date.now()}.png`);
    await base.write(basePath);

    const displayName = normalizeText(nameArray.length === 1 ? nameArray[0] : `${nameArray[0]} +${nameArray.length - 1}`);
    const participantCount = Array.isArray(threadInfo.participantIDs) ? threadInfo.participantIDs.length : 0;
    const payload = {
        displayName,
        welcomePrefix: "WELCOME ",
        memberPrefix: `L\u00e0 th\u00e0nh vi\u00ean th\u1ee9 ${participantCount} c\u1ee7a nh\u00f3m`,
        threadName: normalizeText(threadInfo.threadName || "Nh\u00f3m chat"),
        wishLine: "Ch\u00fac b\u1ea1n c\u00f3 nh\u1eefng gi\u00e2y ph\u00fat vui v\u1ebb v\u00e0 \u00fd ngh\u0129a!",
        authorLine: `Th\u00eam b\u1edfi: ${normalizeText(authorName)}`,
        metaLine: `Welcome card by vtr remake • ${new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}`
    };

    const rendered = await renderWelcomeText(basePath, outputPath, payload);
    cleanupNow(basePath);
    if (!rendered) return null;

    return outputPath;
}

module.exports.run = async function ({ api, event, Users }) {
    const { threadID, logMessageData } = event;
    const pathData = path.join(__dirname, "../commands/data/joinNoti.json");

    const botID = api.getCurrentUserID();
    const botAdded = logMessageData.addedParticipants.some(participant => participant.userFbId == botID);

    if (botAdded) {
        await api.changeNickname(`[ ${global.config.PREFIX} ] • ${global.config.BOTNAME || "Bot"}`, threadID, botID);
        return api.sendMessage("[K\u1ebft N\u1ed1i Th\u00e0nh C\u00f4ng]", threadID);
    }

    let dataJson = [];
    try {
        dataJson = JSON.parse(readFileSync(pathData, "utf-8"));
    } catch (error) {
        dataJson = [];
    }

    const thisThread = dataJson.find(item => item.threadID == threadID) || { message: null, enable: true };
    if (!thisThread.enable) return;

    let msg = thisThread.message || [
        "✿────────────────✿",
        "Xin ch\u00e0o: [ {name} ]",
        "Ch\u00e0o m\u1eebng b\u1ea1n \u0111\u1ebfn v\u1edbi: [ {threadName} ]",
        "B\u1ea1n l\u00e0 th\u00e0nh vi\u00ean s\u1ed1: [ {soThanhVien} ]",
        "\u0110\u01b0\u1ee3c th\u00eam b\u1edfi: [ {author} ]",
        "Ch\u00fac b\u1ea1n c\u00f3 m\u1ed9t ng\u00e0y vui v\u1ebb",
        "✿────────────────✿"
    ].join("\n");

    const nameArray = [];
    const mentions = [];

    for (const participant of logMessageData.addedParticipants) {
        if (participant.userFbId == botID) continue;
        const userName = normalizeText(participant.fullName);
        nameArray.push(userName);
        mentions.push({ tag: userName, id: participant.userFbId });

        if (!global.data.allUserID.includes(participant.userFbId)) {
            await Users.createData(participant.userFbId, { name: userName, data: {} });
            global.data.userName.set(participant.userFbId, userName);
            global.data.allUserID.push(participant.userFbId);
        }
    }

    if (nameArray.length === 0) return;

    const threadInfo = await api.getThreadInfo(threadID);
    const authorData = await Users.getData(event.author);
    const authorName = normalizeText(authorData?.name || "Link tham gia");

    const time = moment.tz("Asia/Ho_Chi_Minh");
    const hour = parseInt(time.format("HH"), 10);
    const today = time.format("DD/MM/YYYY");

    let period = "Bu\u1ed5i s\u00e1ng";
    if (hour >= 11) period = "Bu\u1ed5i tr\u01b0a";
    if (hour >= 14) period = "Bu\u1ed5i chi\u1ec1u";
    if (hour >= 19) period = "Bu\u1ed5i t\u1ed1i";

    msg = msg
        .replace(/\{name}/g, nameArray.join(", "))
        .replace(/\{type}/g, nameArray.length > 1 ? "c\u00e1c b\u1ea1n" : "b\u1ea1n")
        .replace(/\{soThanhVien}/g, Array.isArray(threadInfo.participantIDs) ? threadInfo.participantIDs.length : 0)
        .replace(/\{threadName}/g, normalizeText(threadInfo.threadName || "Nh\u00f3m chat"))
        .replace(/\{author}/g, authorName)
        .replace(/\{get}/g, period)
        .replace(/\{bok}/g, today);

    let imagePath = null;
    try {
        imagePath = await createWelcomeCard({
            api,
            threadID,
            threadInfo,
            nameArray,
            authorName,
            firstUserID: logMessageData.addedParticipants.find(participant => participant.userFbId != botID)?.userFbId
        });
    } catch (error) {}

    if (!imagePath) {
        return api.sendMessage({ body: msg, mentions }, threadID);
    }

    return api.sendMessage(
        {
            body: msg,
            mentions,
            attachment: fs.createReadStream(imagePath)
        },
        threadID,
        () => cleanupLater(imagePath),
        event.messageID
    );
};
