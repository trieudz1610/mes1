module.exports.config = {
    name: "kbb",
    version: "2.0.0",
    hasPermssion: 0,
    credits: "vtr remake + Codex",
    description: "Keo bua bao dat cuoc de hon",
    commandCategory: "Tr\u00f2 Ch\u01a1i",
    usages: "[keo|bua|bao] [so tien|all|half|50%|10k]",
    cooldowns: 0
};

const choices = [
    { key: "keo", label: "keo", icon: "✌", aliases: ["keo", "keo", "k"] },
    { key: "bua", label: "bua", icon: "✊", aliases: ["bua", "bua", "b"] },
    { key: "bao", label: "bao", icon: "✋", aliases: ["bao"] }
];
const minimumBet = 50;

function normalizeText(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[\u0111\u0110]/g, "d")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function formatMoney(value) {
    return Number(value || 0).toLocaleString("en-US");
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

function parseChoiceToken(input) {
    const value = normalizeText(input);
    return choices.find((item) => item.aliases.includes(value)) || null;
}

function buildGuide(balance) {
    return [
        "KEO BUA BAO",
        `So du hien tai: ${formatMoney(balance)}$`,
        "Nhap: /kbb [keo|bua|bao] [so tien]",
        "Vi du:",
        "/kbb keo 1000",
        "/kbb bua 10k",
        "/kbb bao all",
        "",
        "Ban thang: +tien cuoc",
        "Ban thua: -tien cuoc",
        "Hoa: khong mat tien"
    ].join("\n");
}

function randomChoice() {
    return choices[Math.floor(Math.random() * choices.length)];
}

module.exports.run = async function ({ api, event, args, Currencies }) {
    const { threadID, messageID, senderID } = event;
    const { getData, increaseMoney, decreaseMoney } = Currencies;
    const moneyUser = (await getData(senderID)).money || 0;
    const normalizedArg = normalizeText(args[0]);

    if (!args.length || ["help", "hd", "huongdan"].includes(normalizedArg)) {
        return api.sendMessage(buildGuide(moneyUser), threadID, messageID);
    }

    const userChoice = parseChoiceToken(args[0]);
    const moneyBet = parseBetToken(args[1], moneyUser);

    if (!userChoice || moneyBet == null) {
        return api.sendMessage(buildGuide(moneyUser), threadID, messageID);
    }

    if (moneyBet < minimumBet) {
        return api.sendMessage(`Tien cuoc toi thieu la ${minimumBet}$. Vi du: /kbb keo 1000`, threadID, messageID);
    }

    if (moneyBet > moneyUser) {
        return api.sendMessage(`Ban chi con ${formatMoney(moneyUser)}$, khong du de dat ${formatMoney(moneyBet)}$.`, threadID, messageID);
    }

    const botChoice = randomChoice();
    let delta = 0;
    let status = "Hoa";

    if (
        (userChoice.key === "keo" && botChoice.key === "bao") ||
        (userChoice.key === "bua" && botChoice.key === "keo") ||
        (userChoice.key === "bao" && botChoice.key === "bua")
    ) {
        status = "Thang";
        delta = moneyBet;
        await increaseMoney(senderID, delta);
    } else if (userChoice.key !== botChoice.key) {
        status = "Thua";
        delta = -moneyBet;
        await decreaseMoney(senderID, moneyBet);
    }

    const nextBalance = moneyUser + delta;
    const resultLine = delta > 0 ? `Ket qua: ${status} +${formatMoney(delta)}$` : delta < 0 ? `Ket qua: ${status} -${formatMoney(Math.abs(delta))}$` : `Ket qua: ${status}`;

    return api.sendMessage(
        [
            "KEO BUA BAO",
            `Ban: ${userChoice.label} ${userChoice.icon}`,
            `Bot: ${botChoice.label} ${botChoice.icon}`,
            `Tien cuoc: ${formatMoney(moneyBet)}$`,
            resultLine,
            `So du moi: ${formatMoney(nextBalance)}$`
        ].join("\n"),
        threadID,
        messageID
    );
};
