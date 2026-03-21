module.exports.config = {
    name: "menu",
    version: "1.1.2",
    hasPermssion: 0,
    credits: "vtr remake",
    description: "Xem danh sach nhom lenh, thong tin lenh",
    commandCategory: "Danh sÃ¡ch lá»‡nh",
    usages: "[...name commands|all|per <permission level>]",
    cooldowns: 5,
    envConfig: {
        autoUnsend: {
            status: true,
            timeOut: 60
        },
        sendAttachments: {
            status: true,
            random: true,
            url: "https://i.imgur.com/LKkw8SL.jpg"
        }
    }
};

const { findBestMatch } = require("string-similarity");
const { getCommandCategory } = require("../../utils/commandCategory");

const {
    autoUnsend = module.exports.config.envConfig.autoUnsend,
    sendAttachments = module.exports.config.envConfig.sendAttachments
} = global.config == undefined ? {} : global.config.menu == undefined ? {} : global.config.menu;

module.exports.run = async function ({ api, event, args }) {
    const { sendMessage: send, unsendMessage: un } = api;
    const { threadID: tid, messageID: mid, senderID: sid } = event;
    const cmds = global.client.commands;
    const isAdmin = global.config.ADMINBOT.includes(sid);

    if (args.length >= 1) {
        if (args[0] === "per" && !isNaN(args[1])) {
            const permissionLevel = parseInt(args[1], 10);
            const filteredCmds = filterCommandsByPermission(cmds.values(), permissionLevel);
            let txt = `Commands with permission level ${permissionLevel}\n`;
            let count = 0;

            for (const cmd of filteredCmds) {
                txt += `${++count}. ${cmd.config.name} | ${cmd.config.description}\n`;
            }

            const msg = sendAttachments.status ? { body: txt } : txt;
            return send(msg, tid, (error, info) => autoUnsend.status ? setTimeout((messageId) => un(messageId), 1000 * autoUnsend.timeOut, info.messageID) : "");
        }

        if (typeof cmds.get(args.join(" ")) === "object") {
            const body = infoCmds(cmds.get(args.join(" ")).config, tid);
            const msg = sendAttachments.status ? { body } : body;
            return send(msg, tid, mid);
        }

        if (args[0] === "all") {
            const data = filterCommands(cmds.values(), isAdmin);
            let txt = "Menu all\n";
            let count = 0;

            for (const cmd of data) {
                txt += `${++count}. ${cmd.config.name} | ${cmd.config.description}\n`;
            }

            const msg = sendAttachments.status ? { body: txt } : txt;
            return send(msg, tid, (error, info) => autoUnsend.status ? setTimeout((messageId) => un(messageId), 1000 * autoUnsend.timeOut, info.messageID) : "");
        }

        const cmdsValue = filterCommands(cmds.values(), isAdmin);
        const arrayCmds = [];

        for (const cmd of cmdsValue) arrayCmds.push(cmd.config.name);

        const similarly = findBestMatch(args.join(" "), arrayCmds);
        if (similarly.bestMatch.rating >= 0.3) {
            return send(` "${args.join(" ")}" la lenh gan giong la "${similarly.bestMatch.target}" ?`, tid, mid);
        }

        return;
    }

    const data = commandsGroup(isAdmin);
    const totalCmds = data.reduce((acc, cur) => acc + cur.commandsName.length, 0);
    let txt = "====== Menu ======\n";
    let count = 0;

    for (const { commandCategory, commandsName } of data) {
        txt += `${++count}. ${commandCategory} || co ${commandsName.length} lenh\n`;
    }

    txt += `╭────╮\n ${totalCmds} lenh\n╰────╯\n➜ Reply tu 1 den ${data.length} de chon nhom lenh\n➜ Reply so chi de xem thong tin lenh\n➜ Muon dung lenh hay go: ${prefix(tid)}ten_lenh\n➜ Go tu dong sau: 60s\n➜ Ban co the tha icon 👍 de bot go tin nhan`;

    const msg = sendAttachments.status ? { body: txt } : txt;
    send(msg, tid, (error, info) => {
        global.client.handleReply.push({
            name: module.exports.config.name,
            messageID: info.messageID,
            author: sid,
            case: "infoGr",
            data
        });

        if (autoUnsend.status) {
            setTimeout((messageId) => un(messageId), 1000 * autoUnsend.timeOut, info.messageID);
        }
    });
};

module.exports.handleReply = async function ({ handleReply, api, event }) {
    const { sendMessage: send, unsendMessage: un } = api;
    const { threadID: tid, messageID: mid, senderID: sid, args } = event;

    if (sid != handleReply.author) {
        const msg = sendAttachments.status ? { body: "Di ra cho khac choi" } : "Di ra cho khac choi";
        return send(msg, tid, mid);
    }

    switch (handleReply.case) {
        case "infoGr": {
            const data = handleReply.data[(+args[0]) - 1];
            if (data == undefined) {
                const txt = `"${args[0]}" khong nam trong so thu tu menu`;
                const msg = sendAttachments.status ? { body: txt } : txt;
                return send(msg, tid, mid);
            }

            un(handleReply.messageID);
            let txt = `『 ${data.commandCategory} 』\n\n`;
            let count = 0;

            for (const name of data.commandsName) {
                txt += `${++count}. ${name}\n`;
            }

            txt += `\n\n➩ Reply tu 1 den ${data.commandsName.length} de xem thong tin lenh\n➩ Sau do go ${prefix(tid)}ten_lenh de dung\n➩ Go tu dong sau: 60s`;

            const msg = sendAttachments.status ? { body: txt } : txt;
            send(msg, tid, (error, info) => {
                global.client.handleReply.push({
                    name: module.exports.config.name,
                    messageID: info.messageID,
                    author: sid,
                    case: "infoCmds",
                    data: data.commandsName
                });

                if (autoUnsend.status) {
                    setTimeout((messageId) => un(messageId), 1000 * autoUnsend.timeOut, info.messageID);
                }
            });
            break;
        }

        case "infoCmds": {
            const data = global.client.commands.get(handleReply.data[(+args[0]) - 1]);
            if (typeof data != "object") {
                const txt = `"${args[0]}" khong nam trong so thu tu menu`;
                const msg = sendAttachments.status ? { body: txt } : txt;
                return send(msg, tid, mid);
            }

            const { config = {} } = data || {};
            un(handleReply.messageID);
            const msg = sendAttachments.status ? { body: infoCmds(config, tid) } : infoCmds(config, tid);
            send(msg, tid, mid);
            break;
        }

        default:
            break;
    }
};

function filterCommands(commands, isAdmin) {
    return Array.from(commands).filter((cmd) => {
        const { hasPermssion } = cmd.config;
        const commandCategory = getCommandCategory(cmd.config);
        if (isAdmin) return true;
        return commandCategory !== "Hệ Thống" && hasPermssion < 2;
    });
}

function filterCommandsByPermission(commands, permissionLevel) {
    return Array.from(commands).filter((cmd) => cmd.config.hasPermssion === permissionLevel);
}

function commandsGroup(isAdmin) {
    const array = [];
    const cmds = filterCommands(global.client.commands.values(), isAdmin);

    for (const cmd of cmds) {
        const { name } = cmd.config;
        const commandCategory = getCommandCategory(cmd.config);
        const found = array.find((item) => item.commandCategory == commandCategory);
        if (!found) array.push({ commandCategory, commandsName: [name] });
        else found.commandsName.push(name);
    }

    array.sort(sortCompare("commandsName"));
    return array;
}

function infoCmds(config, tid) {
    const baseUsage = config.usages && config.usages.trim() ? `${config.name} ${config.usages}` : config.name;
    const commandUsage = config.usePrefix === false ? baseUsage : `${prefix(tid)}${baseUsage}`;

    return `${config.name}\n\n➜ Phien ban : ${config.version}\n➜ Quyen han : ${premssionTxt(config.hasPermssion)}\n➜ Tac gia : ${config.credits}\n➜ Mo ta : ${config.description}\n➜ Thuoc nhom : ${getCommandCategory(config)}\n➜ Cach dung : ${config.usages || "Khong co"}\n➜ Go de chay : ${commandUsage}\n➜ Thoi gian cho : ${config.cooldowns} giay\n`;
}

function premssionTxt(value) {
    return value == 0 ? "Thanh Vien" : value == 1 ? "Quan Tri Vien Nhom" : value == 2 ? "Nguoi Dieu Hanh Bot" : "ADMINBOT";
}

function prefix(threadID) {
    const tidData = global.data.threadData.get(threadID) || {};
    return tidData.PREFIX || global.config.PREFIX;
}

function sortCompare(key) {
    return function (a, b) {
        return (a[key].length > b[key].length ? 1 : a[key].length < b[key].length ? -1 : 0) * -1;
    };
}
