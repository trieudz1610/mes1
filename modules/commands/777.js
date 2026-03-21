const slot = require("./slot");

module.exports.config = {
    name: "777",
    version: "2.0.0",
    hasPermssion: 0,
    credits: "vtr remake + Codex",
    description: "May quay 777 de dat cuoc de hon",
    commandCategory: "Tr\u00f2 Ch\u01a1i",
    usages: "[so tien|all|half|50%|10k]",
    cooldowns: 5
};

module.exports.run = async function (context) {
    return slot.runSlotGame(context, {
        commandName: module.exports.config.name,
        title: "777"
    });
};
