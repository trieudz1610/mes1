const baucua = require("./baucua");

module.exports.config = {
    name: "bautom",
    version: "1.0.0",
    hasPermssion: 0,
    credits: "vtr remake + Codex",
    description: "Alias cho game bau cua",
    commandCategory: "Tr\u00f2 Ch\u01a1i",
    usages: "[bau|cua|ca|nai|ga|tom] [so tien|all|half|50%]",
    cooldowns: 2
};

module.exports.run = async function (context) {
    return baucua.runGame({
        ...context,
        commandName: module.exports.config.name,
        replyHandlerName: module.exports.config.name
    });
};

module.exports.handleReply = async function (context) {
    return baucua.handleReplyGame(context);
};
