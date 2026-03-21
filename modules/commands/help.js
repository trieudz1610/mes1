const moment = require("moment-timezone");
const stringSimilarity = require("string-similarity");
const { getCommandCategory } = require("../../utils/commandCategory");

module.exports.config = {
    name: "help",
    version: "2.0.0",
    hasPermssion: 0,
    credits: "vtr remake", // mod lại: vtr remake
    description: "Xem danh sách lệnh và thông tin chi tiết",
    commandCategory: "Danh sách lệnh",
    usages: "[tên lệnh/all]",
    cooldowns: 5
};

module.exports.languages = {
    vi: {},
    en: {}
};

module.exports.run = async function ({ api, event, args }) {
    const { commands } = global.client;
    const { threadID, messageID, senderID } = event;
    const threadData = global.data.threadData.get(threadID) || {};
    const prefix = threadData.PREFIX || global.config.PREFIX;
    const input = String(args[0] || "").toLowerCase().trim();
    const timeNow = moment.tz("Asia/Ho_Chi_Minh").format("DD/MM/YYYY || HH:mm:ss");

    if (input === "all") {
        const lines = ["=== DANH SÁCH LỆNH ===", ""];
        const allCommands = [...commands.values()].sort((a, b) => a.config.name.localeCompare(b.config.name, "vi"));

        allCommands.forEach((command, index) => {
            lines.push(`${index + 1}. ${command.config.name}: ${command.config.description || "Không có mô tả"}`);
        });

        return api.sendMessage(lines.join("\n"), threadID, messageID);
    }

    if (input) {
        const command = commands.get(input);

        if (!command) {
            const allCommandNames = [...commands.keys()];
            const suggestion = stringSimilarity.findBestMatch(input, allCommandNames).bestMatch;
            const body = [
                "=== HELP ===",
                `Không tìm thấy lệnh "${input}" trong hệ thống.`,
                suggestion?.target ? `Lệnh gần giống nhất: "${suggestion.target}"` : ""
            ].filter(Boolean).join("\n");

            return api.sendMessage(body, threadID, messageID);
        }

        const config = command.config;
        const usage = formatUsage(prefix, config.name, config.usages);
        const body = [
            "=== THÔNG TIN LỆNH ===",
            `Tên: ${config.name} (${config.version || "1.0.0"})`,
            `Quyền hạn: ${formatPermission(config.hasPermssion)}`,
            `Tác giả: ${config.credits || "Không rõ"}`,
            `Mô tả: ${config.description || "Không có mô tả"}`,
            `Nhóm lệnh: ${getCommandCategory(config)}`,
            `Cách dùng: ${usage}`,
            `Cooldown: ${config.cooldowns || 0}s`
        ].join("\n");

        return api.sendMessage(body, threadID, messageID);
    }

    const categoryMap = new Map();

    for (const command of commands.values()) {
        const category = getCommandCategory(command.config);
        const permission = Number(command.config.hasPermssion) || 0;

        if (!categoryMap.has(category)) {
            categoryMap.set(category, {
                category,
                permission,
                commands: []
            });
        }

        categoryMap.get(category).commands.push(command.config.name);
    }

    const categories = [...categoryMap.values()]
        .sort((a, b) => b.commands.length - a.commands.length || a.category.localeCompare(b.category, "vi"));

    const body = [
        "====== HELP COMMAND ======",
        ""
    ];

    for (const item of categories) {
        item.commands.sort((a, b) => a.localeCompare(b, "vi"));
        body.push(`Nhóm lệnh: ${item.category.toUpperCase()}`);
        body.push(`Số lệnh: ${item.commands.length}`);
        body.push(`Quyền hạn: ${formatPermission(item.permission)}`);
        body.push(`Các lệnh: ${item.commands.join(", ")}`);
        body.push("");
    }

    body.push(`Tổng số lệnh hiện có: ${commands.size}`);
    body.push(`Xem thông tin bot: gõ "${prefix}status".`);
    body.push(`Cách dùng: gõ "${prefix}help <tên lệnh>" để xem chi tiết.`);
    body.push(`Cách dùng: gõ "${prefix}help all" để xem toàn bộ danh sách.`);
    body.push("");
    body.push(`⏰ ${timeNow}`);

    return api.sendMessage(
        { body: body.join("\n") },
        threadID,
        messageID
    );
};

function formatPermission(permission) {
    const level = Number(permission) || 0;
    if (level === 0) return "Thành viên";
    if (level === 1) return "Quản trị viên";
    if (level === 2) return "SUPPORTBOT";
    if (level === 3) return "ADMINBOT";
    return "Không xác định";
}

function formatUsage(prefix, commandName, usages) {
    if (Array.isArray(usages)) {
        return `${prefix}${commandName}${usages.length ? ` ${usages.join(" ")}` : ""}`.trim();
    }

    const usageText = String(usages || "").trim();
    return `${prefix}${commandName}${usageText ? ` ${usageText}` : ""}`.trim();
}

function formatUptime(totalSeconds) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = Math.floor(totalSeconds % 60);

    const parts = [];
    if (hours) parts.push(`${hours} giờ`);
    if (minutes || hours) parts.push(`${minutes} phút`);
    parts.push(`${seconds} giây`);
    return parts.join(" ");
}
