const works = [
    {
        name: "cau ca",
        done: [
            "{name} vua bat duoc ca den long va ban duoc {money}$",
            "{name} vua bat duoc ca map va ban duoc {money}$",
            "{name} vua bat duoc tom tit va ban duoc {money}$",
            "{name} vua bat duoc ca ngu va ban duoc {money}$",
            "{name} vua bat duoc ca thu va ban duoc {money}$",
            "{name} vua bat duoc ca koi va ban duoc {money}$",
            "{name} vua bat duoc ca tre va ban duoc {money}$",
            "{name} vua bat duoc ca chep va ban duoc {money}$"
        ]
    },
    {
        name: "san thu hoang",
        done: [
            "{name} ban duoc con ran va ban duoc {money}$",
            "{name} ban duoc con rong komodo va ban duoc {money}$",
            "{name} ban duoc con boi ca va ban duoc {money}$",
            "{name} ban duoc con gau nau va ban duoc {money}$"
        ]
    },
    {
        name: "dao da",
        done: [
            "{name} da dao duoc vien kim cuong va ban duoc {money}$",
            "{name} da dao duoc vang va ban duoc {money}$",
            "{name} da dao duoc quang sat va ban duoc {money}$",
            "{name} da dao duoc ngoc luc bao va ban duoc {money}$"
        ]
    },
    {
        name: "ban chim",
        done: [
            "{name} ban duoc con chim den va ban duoc {money}$",
            "{name} ban duoc con dai bang va ban duoc {money}$",
            "{name} ban duoc con chim en va ban duoc {money}$"
        ]
    },
    {
        name: "giao hang",
        done: [
            "{name} vua giao mot don hang thanh cong va nhan duoc {money}$",
            "{name} ship do an den tan noi va bo tui {money}$",
            "{name} chay don xuyen trua va kiem duoc {money}$"
        ]
    },
    {
        name: "phuc vu quan cafe",
        done: [
            "{name} vua phuc vu ca ban dong khach va nhan {money}$ tien tip",
            "{name} pha cafe cho khach va duoc tra {money}$",
            "{name} don ban that nhanh va nhan duoc {money}$"
        ]
    },
    {
        name: "ban banh mi",
        done: [
            "{name} ban het me banh mi buoi sang va lai {money}$",
            "{name} vua ban banh mi trung xuc xich va thu ve {money}$",
            "{name} dong khach mua banh mi nen kiem duoc {money}$"
        ]
    },
    {
        name: "lam nong trai",
        done: [
            "{name} thu hoach rau sach va ban duoc {money}$",
            "{name} vua vat sua bo xong va kiem duoc {money}$",
            "{name} cham soc vuon trai cay va thu ve {money}$"
        ]
    },
    {
        name: "sua xe",
        done: [
            "{name} thay lop xe cho khach va nhan {money}$",
            "{name} sua may thanh cong va kiem duoc {money}$",
            "{name} bao tri dong co cho khach va bo tui {money}$"
        ]
    },
    {
        name: "lap trinh freelance",
        done: [
            "{name} fix bug xuyen dem va nhan duoc {money}$",
            "{name} ban giao website dung han va kiem {money}$",
            "{name} vua code xong tinh nang moi va duoc tra {money}$"
        ]
    },
    {
        name: "thiet ke do hoa",
        done: [
            "{name} lam poster cho khach va nhan {money}$",
            "{name} thiet ke logo dep nen kiem duoc {money}$",
            "{name} vua chot file banner va thu ve {money}$"
        ]
    },
    {
        name: "stream game",
        done: [
            "{name} stream mot tran cuc hay va nhan donate {money}$",
            "{name} len xu huong nho mot pha highlight va kiem {money}$",
            "{name} vua het buoi stream va tong ket duoc {money}$"
        ]
    },
    {
        name: "thu gom ve chai",
        done: [
            "{name} gom duoc dong nat va ban duoc {money}$",
            "{name} thu mua ve chai ca buoi va kiem {money}$",
            "{name} vua phan loai phe lieu xong va thu ve {money}$"
        ]
    },
    {
        name: "chup anh su kien",
        done: [
            "{name} chup anh cho mot buoi tiec va nhan {money}$",
            "{name} vua giao album cho khach va duoc tra {money}$",
            "{name} bat duoc nhieu khoanh khac dep va kiem {money}$"
        ]
    },
    {
        name: "dan nhac duong pho",
        done: [
            "{name} hat giua pho va nhan duoc {money}$ tu nguoi nghe",
            "{name} dan mot ban nhac cuc hay va gom duoc {money}$",
            "{name} vua ket thuc buoi dien nho va thu ve {money}$"
        ]
    }
];

const COOLDOWN_MS = 60 * 60 * 1000;

module.exports.config = {
    name: "work",
    version: "1.0.0",
    hasPermssion: 0,
    credits: "vtr remake + Codex",
    description: "Lam viec de nhan tien",
    commandCategory: "Kiem Tien",
    usages: "",
    cooldowns: 3
};

function padNumber(value) {
    return value < 10 ? `0${value}` : String(value);
}

function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function ensureReplyStore() {
    if (!global.client) global.client = {};
    if (!Array.isArray(global.client.handleReply)) global.client.handleReply = [];
}

function removeReply(messageID) {
    ensureReplyStore();
    global.client.handleReply = global.client.handleReply.filter((item) => item.messageID !== messageID);
}

function buildMenuText() {
    return [
        "[ Cong viec ]",
        ...works.map((work, index) => `[${index + 1}] ${work.name}`),
        "",
        "-> Reply so tuong ung de chon cong viec."
    ].join("\n");
}

async function sendMenu({ api, event, replyHandlerName }) {
    ensureReplyStore();
    return api.sendMessage({ body: buildMenuText() }, event.threadID, (error, info) => {
        if (!error && info && info.messageID) {
            global.client.handleReply.push({
                name: replyHandlerName,
                author: event.senderID,
                originEvent: event,
                messageID: info.messageID
            });
        }
    }, event.messageID);
}

async function processChoice({ api, event, Users, Currencies, handleReply }) {
    const uid = event.senderID;
    const user = await Users.getData(uid);
    if (!user) return api.sendMessage("Error", event.threadID, event.messageID);
    if (String(uid) !== String(handleReply.author)) return;

    const data = user.data || {};
    const send = (msg) => api.sendMessage(msg, event.threadID, event.messageID);

    if (data.work && data.work >= Date.now()) {
        const remaining = data.work - Date.now();
        return send(`Hay lam viec sau: ${padNumber(Math.floor(remaining / 60000))} phut ${padNumber(Math.floor((remaining / 1000) % 60))} giay.`);
    }

    const index = parseInt(event.body, 10) - 1;
    if (Number.isNaN(index) || index < 0 || index >= works.length) {
        return send(`Cong viec khong hop le, vui long reply so tu 1 den ${works.length}.`);
    }

    const work = works[index];
    data.work = Date.now() + COOLDOWN_MS;
    await Users.setData(uid, { ...user, data });

    removeReply(handleReply.messageID);
    api.unsendMessage(handleReply.messageID);

    await send(`Dang ${work.name}...`);
    await new Promise((resolve) => setTimeout(resolve, 3500));

    const done = work.done[randomInt(0, work.done.length - 1)];
    const money = randomInt(5000, 20000);
    await send(done.replace(/{name}/g, user.name).replace(/{money}/g, money));
    return Currencies.increaseMoney(uid, money);
}

async function runWork(context, options = {}) {
    const replyHandlerName = options.replyHandlerName || module.exports.config.name;
    return sendMenu({
        api: context.api,
        event: context.event,
        replyHandlerName
    });
}

async function handleReplyWork(context) {
    return processChoice(context);
}

module.exports.runWork = runWork;
module.exports.handleReplyWork = handleReplyWork;

module.exports.run = async function (context) {
    return runWork(context, {
        replyHandlerName: module.exports.config.name
    });
};

module.exports.handleReply = async function (context) {
    return handleReplyWork(context);
};
