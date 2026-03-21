module.exports = function ({ api, models, Users, Threads, Currencies }) {
  const fs = require("fs");
  const stringSimilarity = require("string-similarity");
  const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const logger = require("../../utils/log.js");
  const moment = require("moment-timezone");
  const mediaService = require("../services/mediaService");
  const healthService = require("../services/healthService");

  return async function ({ event }) {
    const dateNow = Date.now(); // ping
    const time = moment.tz("Asia/Ho_Chi_Minh").format("HH:mm:ss DD/MM/YYYY"); // giờ
    const { allowInbox, PREFIX, ADMINBOT, NDH, DeveloperMode, adminOnly, ndhOnly, adminPaseOnly } = global.config;
    const { userBanned, threadBanned, threadInfo, threadData, commandBanned } = global.data;
    const { commands, cooldowns } = global.client;
    const senderID = String(event.senderID);
    const threadID = String(event.threadID);
    const messageID = event.messageID;
    const body = event.body;

    if (typeof body !== "string" || !body.trim()) return;

    const adminIDs = Array.isArray(ADMINBOT) ? ADMINBOT.map(String).filter(Boolean) : [];
    const ndhIDs = Array.isArray(NDH) ? NDH.map(String).filter(Boolean) : [];
    const isAdminBot = adminIDs.includes(senderID);
    const isNdh = ndhIDs.includes(senderID);
    const isInboxBlocked = !allowInbox && senderID === threadID;

    const threadSetting = threadData.get(threadID) || {};
    const currentPrefix = threadSetting.hasOwnProperty("PREFIX") ? threadSetting.PREFIX : PREFIX;
    const prefixRegex = new RegExp(`^(<@!?${senderID}>|${escapeRegex(currentPrefix)})\\s*`);
    const prefixMatch = body.match(prefixRegex);
    const isPrefixedCommand = !!prefixMatch;

    const usagePath = `${__dirname}/usages.json`;
    if (!fs.existsSync(usagePath)) fs.writeFileSync(usagePath, JSON.stringify({}));
    JSON.parse(fs.readFileSync(usagePath));

    if (!global.data.allThreadID.includes(threadID) && !isAdminBot && adminPaseOnly === true) {
      return api.sendMessage("Chỉ admin bot mới được dùng bot trong đoạn chat riêng!", threadID, messageID);
    }

    if (!isAdminBot && adminOnly === true) {
      return api.sendMessage("Chỉ admin bot mới được sử dụng bot!", threadID, messageID);
    }

    if (!isNdh && !isAdminBot && ndhOnly === true) {
      return api.sendMessage("Chỉ NDH mới có thể sử dụng bot", threadID, messageID);
    }

    const dataAdbox = require("./../../modules/commands/cache/data.json");
    const threadInf = threadInfo.get(threadID) || await Threads.getInfo(threadID);
    const threadAdmins = Array.isArray(threadInf.adminIDs) ? threadInf.adminIDs : [];
    const isThreadAdmin = threadAdmins.some((item) => item.id == senderID);

    if (dataAdbox.adminbox.hasOwnProperty(threadID) && dataAdbox.adminbox[threadID] === true && !isAdminBot && !isThreadAdmin && event.isGroup === true && !isNdh) {
      return api.sendMessage("Chỉ quản trị viên mới được sử dụng tính năng này!", event.threadID, event.messageID);
    }

    if (isInboxBlocked && !isAdminBot && !isNdh) return;

    if (userBanned.has(senderID) || threadBanned.has(threadID)) {
      if (!isAdminBot && !isNdh) {
        if (userBanned.has(senderID)) {
          const { reason, dateAdded } = userBanned.get(senderID) || {};
          return api.sendMessage(global.getText("handleCommand", "userBanned", reason, dateAdded), threadID, async (err, info) => {
            await new Promise((resolve) => setTimeout(resolve, 5 * 1000));
            return api.unsendMessage(info.messageID);
          }, messageID);
        }

        if (threadBanned.has(threadID)) {
          const { reason, dateAdded } = threadBanned.get(threadID) || {};
          return api.sendMessage(global.getText("handleCommand", "threadBanned", reason, dateAdded), threadID, async (err, info) => {
            await new Promise((resolve) => setTimeout(resolve, 5 * 1000));
            return api.unsendMessage(info.messageID);
          }, messageID);
        }
      }
    }

    let args = [];
    let commandName = "";
    let command;

    if (isPrefixedCommand) {
      const matchedPrefix = prefixMatch[0];
      args = body.slice(matchedPrefix.length).trim().split(/ +/).filter(Boolean);
      commandName = (args.shift() || "").toLowerCase();
      if (!commandName) return;
      command = commands.get(commandName);
    } else {
      const rawArgs = body.trim().split(/ +/).filter(Boolean);
      commandName = (rawArgs.shift() || "").toLowerCase();
      if (!commandName) return;
      command = commands.get(commandName);
      if (!command || command.config.usePrefix !== false) return;
      args = rawArgs;
    }

    if (!command) {
      if (!isPrefixedCommand) return;

      try {
        const handledDynamicMedia = await mediaService.sendRandomMediaFromJson({ api, event, commandName });
        if (handledDynamicMedia) {
          healthService.noteCommandExecution({
            commandName,
            threadID,
            senderID,
            args,
            source: "dynamic-media"
          });
          return;
        }
      } catch (dynamicMediaError) {
        logger.writeCommandError({
          commandName,
          threadID,
          senderID,
          error: dynamicMediaError
        });
        healthService.noteCommandError({
          commandName,
          threadID,
          senderID,
          error: dynamicMediaError
        });
        return api.sendMessage(`Khong the gui media cho /${commandName}: ${dynamicMediaError.message}`, event.threadID, event.messageID);
      }

      const allCommandNames = [...commands.keys()];
      const checker = stringSimilarity.findBestMatch(commandName, allCommandNames);
      const suggestion = checker.bestMatch?.target;

      if (checker.bestMatch.rating >= 0.5) {
        command = commands.get(suggestion);
      } else {
        return api.sendMessage(
          global.getText("handleCommand", "commandNotExist", suggestion || commandName),
          event.threadID,
          event.messageID
        );
      }
    }

    if (commandBanned.get(threadID) || commandBanned.get(senderID)) {
      if (!isAdminBot) {
        const banThreads = commandBanned.get(threadID) || [];
        const banUsers = commandBanned.get(senderID) || [];

        if (banThreads.includes(command.config.name)) {
          return api.sendMessage(global.getText("handleCommand", "commandThreadBanned", command.config.name), threadID, async (err, info) => {
            await new Promise((resolve) => setTimeout(resolve, 5 * 1000));
            return api.unsendMessage(info.messageID);
          }, messageID);
        }

        if (banUsers.includes(command.config.name)) {
          return api.sendMessage(global.getText("handleCommand", "commandUserBanned", command.config.name), threadID, async (err, info) => {
            await new Promise((resolve) => setTimeout(resolve, 5 * 1000));
            return api.unsendMessage(info.messageID);
          }, messageID);
        }
      }
    }

    if (command.config.commandCategory.toLowerCase() === "nsfw" && !global.data.threadAllowNSFW.includes(threadID) && !isAdminBot) {
      return api.sendMessage(global.getText("handleCommand", "threadNotAllowNSFW"), threadID, async (err, info) => {
        await new Promise((resolve) => setTimeout(resolve, 5 * 1000));
        return api.unsendMessage(info.messageID);
      }, messageID);
    }

    let threadInfo2;
    if (event.isGroup === true) {
      try {
        threadInfo2 = threadInfo.get(threadID) || await Threads.getInfo(threadID);
        if (Object.keys(threadInfo2).length === 0) throw new Error();
      } catch (error) {
        logger(global.getText("handleCommand", "cantGetInfoThread", "error"));
      }
    }

    let permssion = 0;
    const threadInfoo = event.isGroup === true ? (threadInfo.get(threadID) || await Threads.getInfo(threadID)) : { adminIDs: [] };
    const threadAdmins2 = Array.isArray(threadInfoo.adminIDs) ? threadInfoo.adminIDs : [];
    const isThreadAdminForPerm = threadAdmins2.some((item) => item.id == senderID);

    if (isAdminBot) permssion = 3;
    else if (isNdh) permssion = 2;
    else if (isThreadAdminForPerm) permssion = 1;

    let quyenhan = "Thành viên";
    if (command.config.hasPermssion == 1) {
      quyenhan = "Quản trị viên";
    } else if (command.config.hasPermssion == 2) {
      quyenhan = "SUPPORTBOT";
    } else if (command.config.hasPermssion == 3) {
      quyenhan = "ADMINBOT";
    }

    if (command.config.hasPermssion > permssion) {
      return api.sendMessage(`Quyền hạn của lệnh ${command.config.name} là: ${quyenhan}`, event.threadID, event.messageID);
    }

    if (!cooldowns.has(command.config.name)) cooldowns.set(command.config.name, new Map());
    const timestamps = cooldowns.get(command.config.name);
    const expirationTime = (command.config.cooldowns || 1) * 1000;

    if (timestamps.has(senderID) && dateNow < timestamps.get(senderID) + expirationTime) {
      return api.setMessageReaction("😼", event.messageID, (error) => {
        if (error) logger("Đã có lỗi xảy ra khi thực thi setMessageReaction", 2);
      }, true);
    }

    let getText2;
    if (command.languages && typeof command.languages === "object" && command.languages.hasOwnProperty(global.config.language)) {
      getText2 = (...values) => {
        let lang = command.languages[global.config.language][values[0]] || "";
        for (let i = values.length; i > 0; i--) {
          const expReg = RegExp(`%${i}`, "g");
          lang = lang.replace(expReg, values[i]);
        }
        return lang;
      };
    } else {
      getText2 = () => {};
    }

    try {
      if (command.config.commandCategory.toLowerCase() === "random-img" && args.length === 0) {
        const dynamicMediaAliases = mediaService.randomMediaJsonAliasMap[mediaService.normalizeLookupKey(command.config.name)] || [];
        const handledKnownRandomMedia = await mediaService.sendRandomMediaFromJson({
          api,
          event,
          commandName: command.config.name,
          aliases: dynamicMediaAliases
        });

        if (handledKnownRandomMedia) {
          timestamps.set(senderID, dateNow);
          healthService.noteCommandExecution({
            commandName: command.config.name,
            invokedAs: commandName,
            threadID,
            senderID,
            args,
            source: "random-img"
          });

          if (DeveloperMode === true) {
            logger(global.getText("handleCommand", "executeCommand", time, commandName, senderID, threadID, args.join(" "), Date.now() - dateNow), "MODE");
          }

          return;
        }
      }

      const Obj = {
        api,
        event,
        args,
        models,
        Users,
        Threads,
        Currencies,
        permssion,
        getText: getText2
      };

      fs.writeFileSync(usagePath, JSON.stringify(JSON.parse(fs.readFileSync(usagePath)), null, 4));
      await Promise.resolve(command.run(Obj));
      timestamps.set(senderID, dateNow);
      healthService.noteCommandExecution({
        commandName: command.config.name,
        invokedAs: commandName,
        threadID,
        senderID,
        args,
        source: "command"
      });

      if (DeveloperMode === true) {
        logger(global.getText("handleCommand", "executeCommand", time, commandName, senderID, threadID, args.join(" "), Date.now() - dateNow), "MODE");
      }

      return;
    } catch (error) {
      logger.writeCommandError({
        commandName: command.config?.name || commandName,
        invokedAs: commandName,
        threadID,
        senderID,
        error
      });
      healthService.noteCommandError({
        commandName: command.config?.name || commandName,
        invokedAs: commandName,
        threadID,
        senderID,
        error
      });
      return api.sendMessage(global.getText("handleCommand", "commandError", commandName, error), threadID);
    }
  };
};
