module.exports.config = {
    name: "baucua",
    version: "2.2.0",
    hasPermssion: 0,
    credits: "vtr remake + Codex",
    description: "Bau cua de nhap nhanh va de hieu",
    commandCategory: "Tr\u00f2 Ch\u01a1i",
    usages: "[bau|cua|ca|nai|ga|tom] [so tien|all|half|50%]",
    cooldowns: 2
};

const items = [
    { key: "bau", label: "bau", icon: "🍐", aliases: ["bau", "🍐"] },
    { key: "cua", label: "cua", icon: "🦀", aliases: ["cua", "🦀"] },
    { key: "tom", label: "tom", icon: "🦞", aliases: ["tom", "🦞", "🦐"] },
    { key: "ca", label: "ca", icon: "🐟", aliases: ["ca", "🐟", "🐠"] },
    { key: "ga", label: "ga", icon: "🐓", aliases: ["ga", "🐓"] },
    { key: "nai", label: "nai", icon: "🦌", aliases: ["nai", "🦌"] }
];

const minimumBet = 100;
const rewardMultiplier = {
    1: 1,
    2: 2,
    3: 5
};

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

function formatItemWithIcon(item) {
    return `${item.label} ${item.icon}`;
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

function parseItemToken(input) {
    const value = normalizeText(input);
    return items.find((item) => item.aliases.some((alias) => normalizeText(alias) === value)) || null;
}

function parseCompactToken(input, balance) {
    const value = normalizeText(input);
    if (!value) return {};

    for (const item of items) {
        if (value.startsWith(item.key)) {
            const bet = parseBetToken(value.slice(item.key.length), balance);
            if (bet != null) return { item, bet };
        }

        if (value.endsWith(item.key)) {
            const bet = parseBetToken(value.slice(0, value.length - item.key.length), balance);
            if (bet != null) return { item, bet };
        }
    }

    return {};
}

function parseChoiceToken(input) {
    const value = normalizeText(input);
    if (!value) return null;

    if (/^\d+$/.test(value)) {
        const index = parseInt(value, 10) - 1;
        return items[index] || null;
    }

    return parseItemToken(value);
}

function parseArguments(args, balance) {
    let chosenItem = null;
    let moneyBet = null;

    for (const arg of args.slice(0, 4)) {
        if (!chosenItem) {
            const item = parseItemToken(arg);
            if (item) {
                chosenItem = item;
                continue;
            }
        }

        if (moneyBet == null) {
            const bet = parseBetToken(arg, balance);
            if (bet != null) {
                moneyBet = bet;
                continue;
            }
        }

        const compact = parseCompactToken(arg, balance);
        if (!chosenItem && compact.item) chosenItem = compact.item;
        if (moneyBet == null && compact.bet != null) moneyBet = compact.bet;
    }

    return { chosenItem, moneyBet };
}

function buildGuide(balance, commandName) {
    return [
        "BAU CUA",
        `So du hien tai: ${formatMoney(balance)}$`,
        "Cach choi:",
        "1. Chon con vat",
        "2. Chon tien cuoc",
        "3. Bot se lac 3 lan xuc xac bau cua",
        "",
        "Nhap nhanh:",
        `/${commandName} 1000`,
        `/${commandName} cua 1000`,
        `/${commandName} 1000 tom`,
        `/${commandName} cua1000`,
        "",
        "Neu chi nhap so tien, bot se cho ban reply 1-6 de chon.",
        "Cac cua: bau, cua, tom, ca, ga, nai",
        "Thuong: trung 1 con x1, 2 con x2, 3 con x5"
    ].join("\n");
}

function buildChooseItemText(moneyBet, commandName) {
    return [
        "BAU CUA",
        `Tien cuoc: ${formatMoney(moneyBet)}$`,
        "Reply 1-6 de chon, hoac nhap ten con vat:",
        "1. bau",
        "2. cua",
        "3. tom",
        "4. ca",
        "5. ga",
        "6. nai",
        "",
        `Hoac go lai: /${commandName} cua ${moneyBet}`,
        "Vi du reply: 2 hoac cua"
    ].join("\n");
}

function buildChooseBetText(chosenItem, commandName) {
    return [
        "BAU CUA",
        `Ban da chon: ${formatItemWithIcon(chosenItem)}`,
        "Reply so tien cuoc. Vi du:",
        "100",
        "1000",
        "50%",
        "all",
        "",
        `Hoac go lai: /${commandName} ${chosenItem.label} 1000`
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

async function playRound({ api, event, Currencies, chosenItem, moneyBet }) {
    const { threadID, messageID, senderID } = event;
    const moneyUser = (await Currencies.getData(senderID)).money || 0;

    if (moneyBet < minimumBet) {
        return api.sendMessage(`Tien cuoc toi thieu la ${minimumBet}$.`, threadID, messageID);
    }

    if (moneyBet > moneyUser) {
        return api.sendMessage(`Ban chi con ${formatMoney(moneyUser)}$, khong du dat ${formatMoney(moneyBet)}$.`, threadID, messageID);
    }

    const results = Array.from({ length: 3 }, () => items[Math.floor(Math.random() * items.length)]);
    const matchedCount = results.filter((item) => item.key === chosenItem.key).length;
    const resultText = results.map((item) => formatItemWithIcon(item)).join(" | ");
    let body = `Ket qua: ${resultText}\nBan chon: ${formatItemWithIcon(chosenItem)}\nTien cuoc: ${formatMoney(moneyBet)}$`;

    if (matchedCount > 0) {
        const payout = moneyBet * rewardMultiplier[matchedCount];
        await Currencies.increaseMoney(senderID, payout);
        body += `\nTrung ${matchedCount} lan, ban thang ${formatMoney(payout)}$.`;
        body += `\nSo du moi: ${formatMoney(moneyUser + payout)}$`;
        return api.sendMessage(body, threadID, messageID);
    }

    await Currencies.decreaseMoney(senderID, moneyBet);
    body += `\nKhong trung roi, ban mat ${formatMoney(moneyBet)}$.`;
    body += `\nSo du moi: ${formatMoney(moneyUser - moneyBet)}$`;
    return api.sendMessage(body, threadID, messageID);
}

async function sendChooseItemPrompt({ api, event, moneyBet, commandName, replyHandlerName }) {
    return sendTrackedMessage(
        api,
        buildChooseItemText(moneyBet, commandName),
        event.threadID,
        event.messageID,
        {
            name: replyHandlerName,
            author: event.senderID,
            type: "choose-item",
            moneyBet,
            commandName
        }
    );
}

async function sendChooseBetPrompt({ api, event, chosenItem, commandName, replyHandlerName }) {
    return sendTrackedMessage(
        api,
        buildChooseBetText(chosenItem, commandName),
        event.threadID,
        event.messageID,
        {
            name: replyHandlerName,
            author: event.senderID,
            type: "choose-bet",
            chosenItemKey: chosenItem.key,
            commandName
        }
    );
}

async function runGame(context, options = {}) {
    const { api, event, args, Currencies } = context;
    const commandName = options.commandName || module.exports.config.name;
    const replyHandlerName = options.replyHandlerName || module.exports.config.name;
    const { threadID, messageID, senderID } = event;
    const moneyUser = (await Currencies.getData(senderID)).money || 0;

    if (!args.length || ["help", "hd", "huongdan"].includes(normalizeText(args[0]))) {
        return api.sendMessage(buildGuide(moneyUser, commandName), threadID, messageID);
    }

    const { chosenItem, moneyBet } = parseArguments(args, moneyUser);

    if (chosenItem && moneyBet != null) {
        return playRound({ api, event, Currencies, chosenItem, moneyBet });
    }

    if (!chosenItem && moneyBet != null) {
        return sendChooseItemPrompt({ api, event, moneyBet, commandName, replyHandlerName });
    }

    if (chosenItem && moneyBet == null) {
        return sendChooseBetPrompt({ api, event, chosenItem, commandName, replyHandlerName });
    }

    return api.sendMessage(buildGuide(moneyUser, commandName), threadID, messageID);
}

async function handleReplyGame({ api, event, handleReply, Currencies }) {
    if (String(event.senderID) !== String(handleReply.author)) return;

    if (handleReply.type === "choose-item") {
        const chosenItem = parseChoiceToken(event.body);
        if (!chosenItem) {
            return api.sendMessage("Reply 1-6 hoac nhap ten cua: bau, cua, tom, ca, ga, nai. Vi du: 2 hoac cua.", event.threadID, event.messageID);
        }

        removeReply(handleReply.messageID);
        api.unsendMessage(handleReply.messageID);

        return playRound({
            api,
            event,
            Currencies,
            chosenItem,
            moneyBet: handleReply.moneyBet
        });
    }

    if (handleReply.type === "choose-bet") {
        const moneyUser = (await Currencies.getData(event.senderID)).money || 0;
        const moneyBet = parseBetToken(event.body, moneyUser);

        if (moneyBet == null) {
            return api.sendMessage("Reply so tien hop le nhu 100, 1000, 50% hoac all. Vi du: 1000", event.threadID, event.messageID);
        }

        const chosenItem = items.find((item) => item.key === handleReply.chosenItemKey);
        if (!chosenItem) {
            removeReply(handleReply.messageID);
            api.unsendMessage(handleReply.messageID);
            return api.sendMessage(`Khong tim thay cua da chon. Hay choi lai bang /${handleReply.commandName || module.exports.config.name}.`, event.threadID, event.messageID);
        }

        removeReply(handleReply.messageID);
        api.unsendMessage(handleReply.messageID);

        return playRound({
            api,
            event,
            Currencies,
            chosenItem,
            moneyBet
        });
    }
}

module.exports.runGame = runGame;
module.exports.handleReplyGame = handleReplyGame;

module.exports.run = async function (context) {
    return runGame(context, {
        commandName: module.exports.config.name,
        replyHandlerName: module.exports.config.name
    });
};

module.exports.handleReply = async function (context) {
    return handleReplyGame(context);
};
