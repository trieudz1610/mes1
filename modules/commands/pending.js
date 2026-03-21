module.exports.config = {
  name: "pending",
  version: "1.0.6",
  credits: "vtr remake",
  hasPermssion: 2,
  description: "Quản lý tin nhắn chờ của bot",
  commandCategory: "Hệ Thống",
  usages: "[u] [t] [a]",
  cooldowns: 5
};

module.exports.handleReply = async function ({ api, event, handleReply }) {
  if (String(event.senderID) !== String(handleReply.author)) return;

  const { body, threadID, messageID } = event;

  if ((isNaN(body) && body.indexOf("c") === 0) || body.indexOf("cancel") === 0) {
    const index = body.slice(1).split(/\s+/);
    for (const singleIndex of index) {
      if (isNaN(singleIndex) || singleIndex <= 0 || singleIndex > handleReply.pending.length) {
        return api.sendMessage(`→ ${singleIndex} không phải là một con số hợp lệ`, threadID, messageID);
      }
    }
    return api.sendMessage("[ PENDING ] - Đã từ chối thành công", threadID, messageID);
  }

  const index = body.split(/\s+/);
  for (const singleIndex of index) {
    if (isNaN(singleIndex) || singleIndex <= 0 || singleIndex > handleReply.pending.length) {
      return api.sendMessage(`→ ${singleIndex} không phải là một con số hợp lệ`, threadID, messageID);
    }

    api.unsendMessage(handleReply.messageID);
    api.changeNickname(
      `[ ${global.config.PREFIX} ] • ${global.config.BOTNAME || "vtr remake"}`,
      handleReply.pending[singleIndex - 1].threadID,
      api.getCurrentUserID()
    );
    api.sendMessage(
      "",
      event.threadID,
      () => api.sendMessage("❯ Nhóm của bạn đã được duyệt liên hệ ADMIN để lấy key thuê bot", handleReply.pending[singleIndex - 1].threadID)
    );
  }

  return api.sendMessage("[ PENDING ] - Đã phê duyệt thành công", threadID, messageID);
};

module.exports.run = async function ({ api, event, args }) {
  if (args.join() === "") {
    return api.sendMessage(
      "❯ Pending user: Hàng chờ người dùng\n❯ Pending thread: Hàng chờ nhóm\n❯ Pending all: Tất cả box đang chờ duyệt",
      event.threadID,
      event.messageID
    );
  }

  const { threadID, messageID } = event;
  const commandName = this.config.name;

  const getPendingThreads = async () => {
    const spam = await api.getThreadList(100, null, ["OTHER"]) || [];
    const pending = await api.getThreadList(100, null, ["PENDING"]) || [];
    return [...spam, ...pending];
  };

  const sendPendingList = (list, label, emptyMessage) => {
    let msg = "";
    let index = 1;

    for (const single of list) msg += `${index++}. ${single.name}\n${single.threadID}\n`;

    if (list.length === 0) {
      return api.sendMessage(emptyMessage, threadID, messageID);
    }

    return api.sendMessage(
      `→ Tổng số ${label}: ${list.length}\n${msg}\nReply (phản hồi) theo stt để duyệt`,
      threadID,
      (error, info) => {
        if (error) return;
        global.client.handleReply.push({
          name: commandName,
          messageID: info.messageID,
          author: event.senderID,
          pending: list
        });
      },
      messageID
    );
  };

  try {
    const list = await getPendingThreads();

    switch (args[0]) {
      case "user":
      case "u":
      case "-u":
      case "User":
        return sendPendingList(
          list.filter((group) => group.isGroup === false),
          "người dùng cần duyệt",
          "[ PENDING ] - Hiện tại không có người dùng nào trong hàng chờ"
        );

      case "thread":
      case "-t":
      case "t":
      case "Thread":
        return sendPendingList(
          list.filter((group) => group.isSubscribed && group.isGroup),
          "nhóm cần duyệt",
          "[ PENDING ] - Hiện tại không có nhóm nào trong hàng chờ"
        );

      case "all":
      case "a":
      case "-a":
      case "al":
        return sendPendingList(
          list.filter((group) => group.isSubscribed),
          "User & Thread cần duyệt",
          "[ PENDING ] - Hiện tại không có User & Thread nào trong hàng chờ"
        );

      default:
        return api.sendMessage("[ PENDING ] - Vui lòng chọn user, thread hoặc all", threadID, messageID);
    }
  } catch (e) {
    return api.sendMessage("[ PENDING ] - Không thể lấy danh sách chờ", threadID, messageID);
  }
};
