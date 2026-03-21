const fs = require("fs");
const path = require("path");

module.exports.config = {
    name: "tx",
    version: "2.0.0",
    hasPermssion: 0,
    credits: "vtr remake + Codex",
    description: "Tai xiu de nhap nhanh va de hieu",
    commandCategory: "Tr\u00f2 Ch\u01a1i",
    usages: "[tai|xiu|bo2|bo3|tong 11|so 4] [so tien]",
    cooldowns: 5
};

const minimumBet = 1000;
const modeList = [
    { key: "tai", label: "tai", needsTarget: false, aliases: ["tai", "t"] },
    { key: "xiu", label: "xiu", needsTarget: false, aliases: ["xiu", "x"] },
    { key: "bo2", label: "bo 2", needsTarget: false, aliases: ["bo2", "b2", "b2gn", "2giong", "2"] },
    { key: "bo3", label: "bo 3", needsTarget: false, aliases: ["bo3", "b3", "b3gn", "3giong", "3"] },
    { key: "tong", label: "tong", needsTarget: true, aliases: ["tong", "cuoctong", "ct"] },
    { key: "so", label: "so", needsTarget: true, aliases: ["so", "cuocso", "cs"] }
];

const payoutByMode = {
    tai: 1,
    xiu: 1,
    bo2: 3,
    bo3: 5
};

function normalizeArgs(args) {
    const normalized = [];

    for (let index = 0; index < args.length; index += 1) {
        const current = normalizeText(args[index]);
        const next = normalizeText(args[index + 1]);

        if (current === "bo" && ["2", "hai", "doi"].includes(next)) {
            normalized.push("bo2");
            index += 1;
            continue;
        }

        if (current === "bo" && ["3", "ba"].includes(next)) {
            normalized.push("bo3");
            index += 1;
            continue;
        }

        if (current === "cuoc" && next === "tong") {
            normalized.push("tong");
            index += 1;
            continue;
        }

        if (current === "cuoc" && next === "so") {
            normalized.push("so");
            index += 1;
            continue;
        }

        normalized.push(args[index]);
    }

    return normalized;
}

function normalizeText(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[\u0111\u0110]/g, "d")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function ensureReplyStore() {
    if (!global.client) global.client = {};
    if (!Array.isArray(global.client.handleReply)) global.client.handleReply = [];
}

function removeReply(messageID) {
    ensureReplyStore();
    global.client.handleReply = global.client.handleReply.filter((item) => item.messageID !== messageID);
}

function formatMoney(value) {
    return Number(value || 0).toLocaleString("en-US");
}

function getImagePath(number) {
    return path.join(__dirname, "data", "taixiu", `${number}.jpeg`);
}

function parseBetToken(input, balance) {
    const value = normalizeText(input);
    if (!value) return null;

    if (["all", "max", "full"].includes(value)) return balance;
    if (["half", "1/2"].includes(value)) return Math.floor(balance / 2);
    if (/^\d+%$/.test(value)) return Math.floor(balance * (parseInt(value, 10) / 100));
    if (/^\d+k$/.test(value)) return parseInt(value, 10) * 1000;
    if (/^\d+m$/.test(value)) return parseInt(value, 10) * 1000000;

    const direct = parseInt(value.replace(/[^\d-]/g, ""), 10);
    return Number.isInteger(direct) ? direct : null;
}

function parseModeToken(input) {
    const value = normalizeText(input);
    return modeList.find((mode) => mode.aliases.includes(value)) || null;
}

function parseModeChoice(input) {
    const value = normalizeText(input);
    if (/^\d+$/.test(value)) {
        const index = parseInt(value, 10) - 1;
        return modeList[index] || null;
    }

    const normalizedInput = normalizeArgs(String(input || "").trim().split(/\s+/).filter(Boolean));
    return parseModeToken(normalizedInput[0] || value);
}

function parseTargetToken(input, mode) {
    if (!mode || !mode.needsTarget) return null;
    const value = parseInt(normalizeText(input), 10);
    if (!Number.isInteger(value)) return null;

    if (mode.key === "tong" && value >= 4 && value <= 17) return value;
    if (mode.key === "so" && value >= 1 && value <= 6) return value;
    return null;
}

function findBetInTokens(tokens, balance) {
    for (const token of tokens) {
        const bet = parseBetToken(token, balance);
        if (bet != null) return bet;
    }
    return null;
}

function findTargetInTokens(tokens, mode) {
    for (const token of tokens) {
        const target = parseTargetToken(token, mode);
        if (target != null) return target;
    }
    return null;
}

function parseArguments(args, balance) {
    const modeIndex = args.findIndex((arg) => parseModeToken(arg));
    const mode = modeIndex >= 0 ? parseModeToken(args[modeIndex]) : null;

    if (!mode) {
        return {
            mode: null,
            target: null,
            bet: findBetInTokens(args, balance)
        };
    }

    const beforeMode = args.slice(0, modeIndex);
    const afterMode = args.slice(modeIndex + 1);
    const target = mode.needsTarget ? findTargetInTokens(afterMode, mode) ?? findTargetInTokens(beforeMode, mode) : null;
    let bet = null;

    if (mode.needsTarget) {
        const remainingAfter = afterMode.filter((token) => parseTargetToken(token, mode) !== target);
        bet = findBetInTokens(beforeMode, balance) ?? findBetInTokens(remainingAfter, balance);
    } else {
        bet = findBetInTokens(afterMode, balance) ?? findBetInTokens(beforeMode, balance);
    }

    return { mode, target, bet };
}

function buildGuide(balance, commandName) {
    return [
        "TAI XIU",
        `So du hien tai: ${formatMoney(balance)}$`,
        "Cach choi:",
        "- tai/xiu: doan tong lon hay nho",
        "- bo 2: trung khi co 2 xuc xac giong nhau",
        "- bo 3: trung khi 3 xuc xac giong nhau",
        "- tong: doan dung tong 3 xuc xac",
        "- so: doan mot mat xuc xac se xuat hien",
        "",
        "Nhap nhanh:",
        `/${commandName} tai 1000`,
        `/${commandName} xiu 1000`,
        `/${commandName} bo2 1000`,
        `/${commandName} bo3 1000`,
        `/${commandName} tong 11 1000`,
        `/${commandName} so 4 1000`,
        `/${commandName} 1000`,
        "",
        "Ban cung co the nhap: bo 2, bo 3, cuoc tong, cuoc so.",
        "Neu chi nhap so tien, bot se cho ban reply 1-6 de chon.",
        "1. tai",
        "2. xiu",
        "3. bo 2",
        "4. bo 3",
        "5. cuoc tong",
        "6. cuoc so"
    ].join("\n");
}

function buildChooseModeText(bet, commandName) {
    return [
        "TAI XIU",
        `Tien cuoc: ${formatMoney(bet)}$`,
        "Reply 1-6 de chon kieu cuoc:",
        "1. tai (x1)",
        "2. xiu (x1)",
        "3. bo 2 (x3)",
        "4. bo 3 (x5)",
        "5. tong (doan tong)",
        "6. so (doan mat so)",
        "",
        `Hoac go lai: /${commandName} tai ${bet}`
    ].join("\n");
}

function buildChooseTargetText(mode, bet, commandName) {
    const targetHint = mode.key === "tong" ? "4 den 17" : "1 den 6";
    const exampleValue = mode.key === "tong" ? "11" : "4";
    const lines = [
        "TAI XIU",
        `Ban da chon: ${mode.label}`,
        mode.key === "tong" ? `Reply tong ban muon cuoc (${targetHint}).` : `Reply mat so ban muon cuoc (${targetHint}).`
    ];

    if (bet != null) lines.push(`Tien cuoc: ${formatMoney(bet)}$`);
    lines.push("", `Vi du: ${exampleValue}`);
    lines.push(`Hoac go lai: /${commandName} ${mode.label} ${exampleValue}${bet != null ? ` ${bet}` : ""}`);

    return lines.join("\n");
}

function buildChooseBetText(mode, target, commandName) {
    const detail = target != null ? ` ${target}` : "";
    return [
        "TAI XIU",
        `Ban da chon: ${mode.label}${detail}`,
        "Reply so tien cuoc. Vi du:",
        "1000",
        "5000",
        "50%",
        "all",
        "",
        `Hoac go lai: /${commandName} ${mode.label}${detail} 1000`
    ].join("\n");
}

function sendTrackedMessage(api, payload, threadID, replyMessageID, replyData) {
    ensureReplyStore();
    return api.sendMessage(payload, threadID, (error, info) => {
        if (!error && info && info.messageID) {
            global.client.handleReply.push({
                ...replyData,
                messageID: info.messageID
            });
        }
    }, replyMessageID);
}

function classifyRoll(numbers) {
    const total = numbers.reduce((sum, value) => sum + value, 0);
    const counts = new Map();

    for (const number of numbers) {
        counts.set(number, (counts.get(number) || 0) + 1);
    }

    const highestDuplicate = Math.max(...counts.values());
    const isTriple = highestDuplicate === 3;
    const isDouble = highestDuplicate >= 2;
    const size = total >= 11 ? "tai" : "xiu";

    return {
        total,
        size,
        isDouble,
        isTriple
    };
}

function describeRoll(rollInfo) {
    if (rollInfo.isTriple) return "bo 3 dong nhat";
    if (rollInfo.isDouble) return "bo 2 dong nhat";
    return rollInfo.size;
}

function getExactTotalRate(total) {
    return total >= 4 && total <= 17 ? 20 : 0;
}

function calculateOutcome({ mode, target, bet, numbers }) {
    const rollInfo = classifyRoll(numbers);
    const description = describeRoll(rollInfo);
    let isWin = false;
    let amount = bet;
    let detail = description;

    if (mode.key === "tai" || mode.key === "xiu") {
        isWin = !rollInfo.isTriple && rollInfo.size === mode.key;
        amount = bet * payoutByMode[mode.key];
    } else if (mode.key === "bo2") {
        isWin = rollInfo.isDouble;
        amount = bet * payoutByMode.bo2;
    } else if (mode.key === "bo3") {
        isWin = rollInfo.isTriple;
        amount = bet * payoutByMode.bo3;
    } else if (mode.key === "tong") {
        isWin = rollInfo.total === target;
        amount = bet * getExactTotalRate(target);
        detail = `tong ${rollInfo.total}`;
    } else if (mode.key === "so") {
        const count = numbers.filter((number) => number === target).length;
        detail = `${target} xuat hien ${count} lan`;

        if (count === 3) {
            isWin = true;
            amount = bet * 5;
        } else if (count === 2) {
            isWin = true;
            amount = bet * 2;
        } else if (count === 1) {
            isWin = true;
            amount = bet * 1;
        } else {
            isWin = false;
            amount = bet;
        }
    }

    return {
        isWin,
        amount,
        rollInfo,
        detail
    };
}

function buildResultMessage({ mode, target, bet, numbers, outcome, nextBalance }) {
    const rolled = numbers.join(" - ");
    const modeDetail = target != null ? `${mode.label} ${target}` : mode.label;
    const amountText = formatMoney(outcome.amount);

    const lines = [
        "TAI XIU",
        `Xuc xac: ${rolled}`,
        `Tong ra: ${outcome.rollInfo.total} (${describeRoll(outcome.rollInfo)})`,
        `Ban dat: ${modeDetail}`,
        `Tien cuoc: ${formatMoney(bet)}$`
    ];

    if (outcome.isWin) {
        lines.push(`Ket qua: Thang +${amountText}$`);
    } else {
        lines.push(`Ket qua: Thua -${amountText}$`);
    }

    if (mode.key === "tong" || mode.key === "so") {
        lines.push(`Chi tiet: ${outcome.detail}`);
    }

    lines.push(`So du moi: ${formatMoney(nextBalance)}$`);
    return lines.join("\n");
}

async function playRound({ api, event, Currencies, mode, target, bet }) {
    const { threadID, messageID, senderID } = event;
    const currentMoney = (await Currencies.getData(senderID)).money || 0;

    if (bet < minimumBet) {
        return api.sendMessage(`Tien cuoc toi thieu la ${minimumBet}$.`, threadID, messageID);
    }

    if (bet > currentMoney) {
        return api.sendMessage(`Ban chi con ${formatMoney(currentMoney)}$, khong du dat ${formatMoney(bet)}$.`, threadID, messageID);
    }

    const numbers = Array.from({ length: 3 }, () => Math.floor(Math.random() * 6) + 1);
    const attachments = numbers
        .map((number) => getImagePath(number))
        .filter((imagePath) => fs.existsSync(imagePath))
        .map((imagePath) => fs.createReadStream(imagePath));

    const outcome = calculateOutcome({ mode, target, bet, numbers });
    const nextBalance = outcome.isWin ? currentMoney + outcome.amount : currentMoney - outcome.amount;

    if (outcome.isWin) await Currencies.increaseMoney(senderID, outcome.amount);
    else await Currencies.decreaseMoney(senderID, outcome.amount);

    const message = buildResultMessage({
        mode,
        target,
        bet,
        numbers,
        outcome,
        nextBalance
    });

    const payload = attachments.length ? { body: message, attachment: attachments } : message;
    return api.sendMessage(payload, threadID, messageID);
}

async function sendChooseModePrompt({ api, event, bet, commandName, replyHandlerName }) {
    return sendTrackedMessage(
        api,
        buildChooseModeText(bet, commandName),
        event.threadID,
        event.messageID,
        {
            name: replyHandlerName,
            author: event.senderID,
            type: "choose-mode",
            bet,
            commandName
        }
    );
}

async function sendChooseTargetPrompt({ api, event, mode, bet, commandName, replyHandlerName }) {
    return sendTrackedMessage(
        api,
        buildChooseTargetText(mode, bet, commandName),
        event.threadID,
        event.messageID,
        {
            name: replyHandlerName,
            author: event.senderID,
            type: "choose-target",
            modeKey: mode.key,
            bet,
            commandName
        }
    );
}

async function sendChooseBetPrompt({ api, event, mode, target, commandName, replyHandlerName }) {
    return sendTrackedMessage(
        api,
        buildChooseBetText(mode, target, commandName),
        event.threadID,
        event.messageID,
        {
            name: replyHandlerName,
            author: event.senderID,
            type: "choose-bet",
            modeKey: mode.key,
            target,
            commandName
        }
    );
}

async function runTx(context, options = {}) {
    const { api, event, args, Currencies } = context;
    const commandName = options.commandName || module.exports.config.name;
    const replyHandlerName = options.replyHandlerName || module.exports.config.name;
    const currentMoney = (await Currencies.getData(event.senderID)).money || 0;
    const normalizedArgs = normalizeArgs(args);

    if (!normalizedArgs.length || ["help", "hd", "huongdan"].includes(normalizeText(normalizedArgs[0]))) {
        return api.sendMessage(buildGuide(currentMoney, commandName), event.threadID, event.messageID);
    }

    const parsed = parseArguments(normalizedArgs, currentMoney);

    if (!parsed.mode && parsed.bet != null) {
        return sendChooseModePrompt({
            api,
            event,
            bet: parsed.bet,
            commandName,
            replyHandlerName
        });
    }

    if (!parsed.mode) {
        return api.sendMessage(buildGuide(currentMoney, commandName), event.threadID, event.messageID);
    }

    if (parsed.mode.needsTarget && parsed.target == null) {
        return sendChooseTargetPrompt({
            api,
            event,
            mode: parsed.mode,
            bet: parsed.bet,
            commandName,
            replyHandlerName
        });
    }

    if (parsed.bet == null) {
        return sendChooseBetPrompt({
            api,
            event,
            mode: parsed.mode,
            target: parsed.target,
            commandName,
            replyHandlerName
        });
    }

    return playRound({
        api,
        event,
        Currencies,
        mode: parsed.mode,
        target: parsed.target,
        bet: parsed.bet
    });
}

async function handleReplyTx({ api, event, handleReply, Currencies }) {
    if (String(event.senderID) !== String(handleReply.author)) return;

    if (handleReply.type === "choose-mode") {
        const mode = parseModeChoice(event.body);
        if (!mode) {
            return api.sendMessage("Reply 1-6 hoac nhap: tai, xiu, bo2, bo3, tong, so. Vi du: tai", event.threadID, event.messageID);
        }

        removeReply(handleReply.messageID);
        api.unsendMessage(handleReply.messageID);

        if (mode.needsTarget) {
            return sendChooseTargetPrompt({
                api,
                event,
                mode,
                bet: handleReply.bet,
                commandName: handleReply.commandName || module.exports.config.name,
                replyHandlerName: handleReply.name
            });
        }

        return playRound({
            api,
            event,
            Currencies,
            mode,
            target: null,
            bet: handleReply.bet
        });
    }

    if (handleReply.type === "choose-target") {
        const mode = modeList.find((item) => item.key === handleReply.modeKey);
        const target = parseTargetToken(event.body, mode);

        if (!mode || target == null) {
            const targetHint = handleReply.modeKey === "tong" ? "4 den 17" : "1 den 6";
            return api.sendMessage(mode && mode.key === "tong" ? `Reply tong hop le ${targetHint}. Vi du: 11` : `Reply mat so hop le ${targetHint}. Vi du: 4`, event.threadID, event.messageID);
        }

        removeReply(handleReply.messageID);
        api.unsendMessage(handleReply.messageID);

        if (handleReply.bet != null) {
            return playRound({
                api,
                event,
                Currencies,
                mode,
                target,
                bet: handleReply.bet
            });
        }

        return sendChooseBetPrompt({
            api,
            event,
            mode,
            target,
            commandName: handleReply.commandName || module.exports.config.name,
            replyHandlerName: handleReply.name
        });
    }

    if (handleReply.type === "choose-bet") {
        const mode = modeList.find((item) => item.key === handleReply.modeKey);
        const currentMoney = (await Currencies.getData(event.senderID)).money || 0;
        const bet = parseBetToken(event.body, currentMoney);

        if (!mode || bet == null) {
            return api.sendMessage("Reply so tien hop le nhu 1000, 5000, 50% hoac all. Vi du: 1000", event.threadID, event.messageID);
        }

        removeReply(handleReply.messageID);
        api.unsendMessage(handleReply.messageID);

        return playRound({
            api,
            event,
            Currencies,
            mode,
            target: handleReply.target,
            bet
        });
    }
}

module.exports.runTx = runTx;
module.exports.handleReplyTx = handleReplyTx;

module.exports.run = async function (context) {
    return runTx(context, {
        commandName: module.exports.config.name,
        replyHandlerName: module.exports.config.name
    });
};

module.exports.handleReply = async function (context) {
    return handleReplyTx(context);
};
