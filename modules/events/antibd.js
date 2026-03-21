const botNicknameService = require("../../includes/services/botNicknameService");

module.exports.config = {
  name: "antibd",
  eventType: ["log:user-nickname"],
  version: "0.1.0",
  credits: "vtr remake + Codex",
  description: "Chong doi biet danh cua Bot"
};

module.exports.run = async function ({ api, event, Users, Threads }) {
  const { logMessageData, threadID, author } = event;
  const botID = String(api.getCurrentUserID());
  const adminBot = Array.isArray(global.config.ADMINBOT) ? global.config.ADMINBOT.map(String) : [];
  const desiredNickname = await botNicknameService.getDesiredNickname();
  const fallbackNickname = `『 ${global.config.PREFIX} 』 ⪼ ${global.config.BOTNAME}`;
  const nickname = desiredNickname || fallbackNickname;

  if (
    String(logMessageData.participant_id) === botID &&
    String(author) !== botID &&
    !adminBot.includes(String(author)) &&
    logMessageData.nickname !== nickname
  ) {
    await botNicknameService.syncThreadNickname({ api, Threads, threadID, force: true });
    const info = await Users.getData(author);
    return api.sendMessage({
      body: `${info.name} - Bạn không có quyền đổi biệt danh của bot!`
    }, threadID);
  }
};
