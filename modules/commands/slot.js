module.exports.config = {
    name: "slot",
    version: "2.1.0",
    hasPermssion: 0,
    credits: "vtr remake + Codex",
    description: "Quay slot 3 o, trung 2 hoac 3 o",
    commandCategory: "Tr\u00f2 Ch\u01a1i",
    usages: "[so tien|all|half|50%|10k]",
    cooldowns: 5
};

const slotItems = ["🍇", "🍉", "🍊", "🍏", "7️⃣", "🍓", "🍒", "🍌", "🥝", "🥑", "🌽"];
const minimumBet = 10;

function formatMoney(value) {
    return Number(value || 0).toLocaleString("en-US");
}

function parseBetToken(input, balance) {
    const value = String(input || "").trim().toLowerCase();
    if (!value) return null;

    if (["all", "max", "full"].includes(value)) return balance;
    if (["half", "1/2"].includes(value)) return Math.floor(balance / 2);
    if (/^\d+%$/.test(value)) return Math.floor(balance * (parseInt(value, 10) / 100));
    if (/^\d+k$/.test(value)) return parseInt(value, 10) * 1000;
    if (/^\d+m$/.test(value)) return parseInt(value, 10) * 1000000;

    const direct = parseInt(value.replace(/[^\d-]/g, ""), 10);
    return Number.isInteger(direct) ? direct : null;
}

function buildGuide(balance, commandName, title) {
    return [
        title,
        `So du hien tai: ${formatMoney(balance)}$`,
        `Nhap: /${commandName} [so tien]`,
        "Vi du:",
        `/${commandName} 1000`,
        `/${commandName} all`,
        `/${commandName} half`,
        `/${commandName} 50%`,
        `/${commandName} 10k`,
        "",
        "Thuong:",
        "- 3 o giong nhau: x9",
        "- 2 o giong nhau: x2",
        "- Khong trung: mat tien cuoc"
    ].join("\n");
}

async function runSlotGame(context, options = {}) {
    const { api, event, args, Currencies } = context;
    const commandName = options.commandName || module.exports.config.name;
    const title = options.title || commandName.toUpperCase();
    const { threadID, messageID, senderID } = event;
    const { getData, increaseMoney, decreaseMoney } = Currencies;
    const moneyUser = (await getData(senderID)).money || 0;
    const normalizedArg = String(args[0] || "").trim().toLowerCase();

    if (!args.length || ["help", "hd", "huongdan"].includes(normalizedArg)) {
        return api.sendMessage(buildGuide(moneyUser, commandName, title), threadID, messageID);
    }

    const moneyBet = parseBetToken(args[0], moneyUser);

    if (moneyBet == null) {
        return api.sendMessage(buildGuide(moneyUser, commandName, title), threadID, messageID);
    }

    if (moneyBet < minimumBet) {
        return api.sendMessage(`Tien cuoc toi thieu la ${minimumBet}$. Vi du: /${commandName} 1000`, threadID, messageID);
    }

    if (moneyBet > moneyUser) {
        return api.sendMessage(`Ban chi con ${formatMoney(moneyUser)}$, khong du de dat ${formatMoney(moneyBet)}$.`, threadID, messageID);
    }

    const results = Array.from({ length: 3 }, () => slotItems[Math.floor(Math.random() * slotItems.length)]);
    const counts = {};
    results.forEach((item) => {
        counts[item] = (counts[item] || 0) + 1;
    });

    const highestMatch = Math.max(...Object.values(counts));
    let payout = 0;
    let body = `${title}\nKet qua: ${results.join(" | ")}\nTien cuoc: ${formatMoney(moneyBet)}$`;

    if (highestMatch === 3) {
        payout = moneyBet * 9;
        await increaseMoney(senderID, payout);
        body += `\nKet qua: Trung lon +${formatMoney(payout)}$`;
        body += `\nSo du moi: ${formatMoney(moneyUser + payout)}$`;
        return api.sendMessage(body, threadID, messageID);
    }

    if (highestMatch === 2) {
        payout = moneyBet * 2;
        await increaseMoney(senderID, payout);
        body += `\nKet qua: Trung 2 o giong nhau +${formatMoney(payout)}$`;
        body += `\nSo du moi: ${formatMoney(moneyUser + payout)}$`;
        return api.sendMessage(body, threadID, messageID);
    }

    await decreaseMoney(senderID, moneyBet);
    body += `\nKet qua: Truot -${formatMoney(moneyBet)}$`;
    body += `\nSo du moi: ${formatMoney(moneyUser - moneyBet)}$`;
    return api.sendMessage(body, threadID, messageID);
}

module.exports.runSlotGame = runSlotGame;

module.exports.run = async function (context) {
    return runSlotGame(context, {
        commandName: module.exports.config.name,
        title: "SLOT"
    });
};
