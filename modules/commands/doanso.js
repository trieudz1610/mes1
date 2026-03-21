module.exports.config = {
    name: "doanso",
    version: "2.0.0",
    hasPermssion: 0,
    credits: "vtr remake + Codex",
    description: "Doan so theo cap do, reply so de choi",
    commandCategory: "Tr\u00f2 Ch\u01a1i",
    usages: "[1-5|de|vua|kho]",
    cooldowns: 5
};

const levels = [
    { level: 1, label: "De", max: 20, reward: 1000 },
    { level: 2, label: "Trung binh", max: 50, reward: 2000 },
    { level: 3, label: "Kho", max: 100, reward: 3000 },
    { level: 4, label: "Rat kho", max: 500, reward: 5000 },
    { level: 5, label: "Sieu kho", max: 1000, reward: 10000 }
];

const maxGuesses = 12;

function normalizeText(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[\u0111\u0110]/g, "d")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function parseLevel(input) {
    const normalized = normalizeText(input);
    if (!normalized) return 1;
    if (/^[1-5]$/.test(normalized)) return Number(normalized);
    if (["de", "easy"].includes(normalized)) return 1;
    if (["vua", "medium", "tb", "trungbinh"].includes(normalized)) return 2;
    if (["kho", "hard"].includes(normalized)) return 3;
    if (["ratkho", "expert"].includes(normalized)) return 4;
    if (["sieukho", "max", "insane"].includes(normalized)) return 5;
    return null;
}

function buildGuide() {
    return [
        "Doan so",
        "Cach choi:",
        "1. Go /doanso [cap do]",
        "2. Bot se nghi 1 con so trong khoang cua cap do do",
        "3. Reply so ban doan cho den khi trung",
        "Cap 1: 1-20 | thuong 1000",
        "Cap 2: 1-50 | thuong 2000",
        "Cap 3: 1-100 | thuong 3000",
        "Cap 4: 1-500 | thuong 5000",
        "Cap 5: 1-1000 | thuong 10000",
        "",
        "Vi du: /doanso 1",
        "Meo: neu khong ghi cap do, bot se mac dinh cap 1",
        "Trong luc choi, go 'stop' de dung"
    ].join("\n");
}

function removeReply(messageID) {
    global.client.handleReply = global.client.handleReply.filter((item) => item.messageID !== messageID);
}

module.exports.run = async ({ api, event, args }) => {
    const levelNumber = parseLevel(args[0]);

    if (levelNumber == null) {
        return api.sendMessage(buildGuide(), event.threadID, event.messageID);
    }

    const selectedLevel = levels.find((item) => item.level === levelNumber);
    const targetNumber = Math.floor(Math.random() * selectedLevel.max) + 1;

    const body = [
        "Doan so bat dau!",
        `Cap do: ${selectedLevel.level} - ${selectedLevel.label}`,
        `Bot dang nghi mot so tu 1 den ${selectedLevel.max}`,
        `Ban co ${maxGuesses} luot doan`,
        `Thuong neu thang: ${selectedLevel.reward}$`,
        "Reply mot con so de choi. Vi du: 12",
        "Go 'stop' de dung."
    ].join("\n");

    api.sendMessage(body, event.threadID, (error, info) => {
        global.client.handleReply.push({
            type: "guessnumber",
            name: module.exports.config.name,
            targetNumber,
            threadID: event.threadID,
            senderID: event.senderID,
            messageID: info.messageID,
            level: levelNumber,
            guesses: 0
        });
    }, event.messageID);
};

module.exports.handleReply = async ({ api, event, handleReply, Currencies }) => {
    if (handleReply.type !== "guessnumber") return;
    if (event.senderID !== handleReply.senderID || event.threadID !== handleReply.threadID) return;

    const normalized = normalizeText(event.body);
    if (["stop", "quit", "thoat", "dung"].includes(normalized)) {
        removeReply(handleReply.messageID);
        return api.sendMessage(`Da dung game. Con so dung la ${handleReply.targetNumber}.`, event.threadID, event.messageID);
    }

    const guess = parseInt(event.body, 10);
    const levelInfo = levels.find((item) => item.level === handleReply.level);

    if (!Number.isInteger(guess)) {
        return api.sendMessage("Hay reply mot con so hop le. Vi du: 12", event.threadID, event.messageID);
    }

    if (guess < 1 || guess > levelInfo.max) {
        return api.sendMessage(`So ban doan phai nam trong khoang 1-${levelInfo.max}. Vi du: ${Math.min(12, levelInfo.max)}.`, event.threadID, event.messageID);
    }

    handleReply.guesses += 1;
    const remaining = maxGuesses - handleReply.guesses;
    const distance = Math.abs(guess - handleReply.targetNumber);

    if (guess === handleReply.targetNumber) {
        await Currencies.increaseMoney(event.senderID, levelInfo.reward);
        removeReply(handleReply.messageID);
        return api.sendMessage(
            `Chuan roi! So dung la ${handleReply.targetNumber}.\nBan nhan duoc ${levelInfo.reward}$.`,
            event.threadID,
            event.messageID
        );
    }

    if (handleReply.guesses >= maxGuesses) {
        removeReply(handleReply.messageID);
        return api.sendMessage(
            `Het ${maxGuesses} luot roi. So dung la ${handleReply.targetNumber}.`,
            event.threadID,
            event.messageID
        );
    }

    const hint = guess < handleReply.targetNumber ? "So can tim lon hon." : "So can tim nho hon.";
    const nearHint = distance <= 3 ? "\nRat gan roi!" : distance <= 10 ? "\nCung kha gan do." : "";
    const encouragement = remaining <= 3 ? "\nSap het luot, can than nhe." : "";

    const index = global.client.handleReply.findIndex((item) => item.messageID === handleReply.messageID);
    if (index !== -1) global.client.handleReply[index] = handleReply;

    return api.sendMessage(
        `${hint}${nearHint}\nCon ${remaining} luot doan.${encouragement}\nReply so tiep theo de thu lai.`,
        event.threadID,
        event.messageID
    );
};
