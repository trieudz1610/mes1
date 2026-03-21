const work = require("./work");

module.exports.config = {
    name: "kiemtien",
    version: "1.0.0",
    hasPermssion: 0,
    credits: "vtr remake + Codex",
    description: "Alias cho work",
    commandCategory: "Kiem Tien",
    usages: "",
    cooldowns: 3
};

module.exports.run = async function (context) {
    return work.runWork(context, {
        replyHandlerName: module.exports.config.name
    });
};

module.exports.handleReply = async function (context) {
    return work.handleReplyWork(context);
};
