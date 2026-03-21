const CATEGORY_ALIASES = new Map([
    ["TrÃƒÂ² ChÃ†Â¡i", "Trò Chơi"],
    ["TrÃ² ChÆ¡i", "Trò Chơi"],
    ["HÃ¡Â»â€¡ ThÃ¡Â»â€˜ng", "Hệ Thống"],
    ["He Thong", "Hệ Thống"],
    ["Danh sÃƒÂ¡ch lÃ¡Â»â€¡nh", "Danh sách lệnh"],
    ["Danh sách lệnh", "Danh sách lệnh"],
    ["Tiá»‡n Ã­ch", "Tiện ích"],
    ["Kiem Tien", "Kiếm Tiền"],
    ["NhÃ³m", "Nhóm"],
    ["KhÃ¡c", "Khác"]
]);

const MONEY_COMMANDS = new Set([
    "bank",
    "daily",
    "donate",
    "kiemtien",
    "money",
    "pay",
    "top",
    "work",
    "works"
]);

function normalizeCategory(category) {
    const rawCategory = String(category || "Khác").trim();
    return CATEGORY_ALIASES.get(rawCategory) || rawCategory;
}

function getCommandCategory(config = {}) {
    const commandName = String(config.name || "").trim().toLowerCase();
    if (MONEY_COMMANDS.has(commandName)) return "Kiếm Tiền";
    return normalizeCategory(config.commandCategory);
}

module.exports = {
    getCommandCategory,
    normalizeCategory
};
