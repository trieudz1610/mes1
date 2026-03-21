const { sendRandomMediaFromJson } = require("../../includes/services/mediaService");

module.exports.config = {
  name: "du",
  version: "2.1.0",
  hasPermssion: 0,
  credits: "vtr remake",
  description: "Gui anh random tu du.json",
  commandCategory: "Random-img",
  usages: "",
  cooldowns: 30
};

module.exports.run = async function ({ api, event }) {
  try {
    const handled = await sendRandomMediaFromJson({
      api,
      event,
      commandName: module.exports.config.name,
      body: "Anh random tu du.json"
    });

    if (!handled) {
      return api.sendMessage("Khong tim thay du.json", event.threadID, event.messageID);
    }
  } catch (error) {
    return api.sendMessage(`Khong the gui media: ${error.message}`, event.threadID, event.messageID);
  }
};
