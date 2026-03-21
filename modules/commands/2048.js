const fs = require("fs-extra");

module.exports.config = {
    name: "2048",
    version: "2.1.0",
    hasPermssion: 0,
    credits: "vtr remake + Codex",
    description: "Game 2048 voi huong dan de hieu",
    commandCategory: "Tr\u00f2 Ch\u01a1i",
    usages: "[new|help|continue]",
    cooldowns: 0
};

const BOARD_SIZE = 4;
const WIN_TILE = 2048;
const gameDir = `${__dirname}/game2048/`;

function normalizeText(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[\u0111\u0110]/g, "d")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function ensureReplyStore() {
    if (!global.client) global.client = {};
    if (!Array.isArray(global.client.handleReply)) global.client.handleReply = [];
}

function removeReply(messageID) {
    ensureReplyStore();
    global.client.handleReply = global.client.handleReply.filter((item) => item.messageID !== messageID);
}

function getSavePath(userID) {
    return `${gameDir}${userID}.json`;
}

function createEmptyBoard() {
    return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(0));
}

function cloneBoard(board) {
    return board.map((row) => [...row]);
}

function getEmptyCells(board) {
    const cells = [];

    for (let row = 0; row < BOARD_SIZE; row += 1) {
        for (let col = 0; col < BOARD_SIZE; col += 1) {
            if (board[row][col] === 0) cells.push({ row, col });
        }
    }

    return cells;
}

function spawnTile(board) {
    const emptyCells = getEmptyCells(board);
    if (!emptyCells.length) return false;

    const cell = emptyCells[Math.floor(Math.random() * emptyCells.length)];
    board[cell.row][cell.col] = Math.random() < 0.9 ? 2 : 4;
    return true;
}

function createNewState() {
    const board = createEmptyBoard();
    spawnTile(board);
    spawnTile(board);
    if (Math.random() < 0.25) spawnTile(board);

    return {
        board,
        score: 0,
        moves: 0
    };
}

function saveState(userID, state) {
    fs.writeFileSync(getSavePath(userID), JSON.stringify(state, null, 2));
}

function loadState(userID) {
    const savePath = getSavePath(userID);
    if (!fs.existsSync(savePath)) return null;

    try {
        const parsed = JSON.parse(fs.readFileSync(savePath, "utf8"));
        if (!Array.isArray(parsed.board)) return null;
        return {
            board: parsed.board,
            score: Number(parsed.score) || 0,
            moves: Number(parsed.moves) || 0
        };
    } catch {
        return null;
    }
}

function deleteState(userID) {
    const savePath = getSavePath(userID);
    if (fs.existsSync(savePath)) fs.unlinkSync(savePath);
}

function boardsEqual(left, right) {
    return JSON.stringify(left) === JSON.stringify(right);
}

function transpose(board) {
    return board[0].map((_, index) => board.map((row) => row[index]));
}

function reverseRows(board) {
    return board.map((row) => [...row].reverse());
}

function slideLineLeft(line) {
    const values = line.filter((cell) => cell !== 0);
    const merged = [];
    let gainedScore = 0;

    for (let index = 0; index < values.length; index += 1) {
        if (values[index] === values[index + 1]) {
            const mergedValue = values[index] * 2;
            merged.push(mergedValue);
            gainedScore += mergedValue;
            index += 1;
        } else {
            merged.push(values[index]);
        }
    }

    while (merged.length < BOARD_SIZE) merged.push(0);

    return { line: merged, gainedScore };
}

function applyMove(board, direction) {
    let workingBoard = cloneBoard(board);

    if (direction === "r") {
        workingBoard = reverseRows(workingBoard);
    } else if (direction === "u") {
        workingBoard = transpose(workingBoard);
    } else if (direction === "d") {
        workingBoard = reverseRows(transpose(workingBoard));
    }

    let gainedScore = 0;
    workingBoard = workingBoard.map((row) => {
        const result = slideLineLeft(row);
        gainedScore += result.gainedScore;
        return result.line;
    });

    if (direction === "r") {
        workingBoard = reverseRows(workingBoard);
    } else if (direction === "u") {
        workingBoard = transpose(workingBoard);
    } else if (direction === "d") {
        workingBoard = transpose(reverseRows(workingBoard));
    }

    return {
        board: workingBoard,
        gainedScore,
        changed: !boardsEqual(board, workingBoard)
    };
}

function hasWinningTile(board) {
    return board.some((row) => row.some((cell) => cell >= WIN_TILE));
}

function canMove(board) {
    if (getEmptyCells(board).length) return true;

    for (let row = 0; row < BOARD_SIZE; row += 1) {
        for (let col = 0; col < BOARD_SIZE; col += 1) {
            const value = board[row][col];
            if (row + 1 < BOARD_SIZE && board[row + 1][col] === value) return true;
            if (col + 1 < BOARD_SIZE && board[row][col + 1] === value) return true;
        }
    }

    return false;
}

function parseMenuChoice(input, hasSave) {
    const normalized = normalizeText(input);

    if (["1", "new", "moi", "batdau", "choimoi"].includes(normalized)) return "new";
    if (["2", "help", "hd", "huongdan"].includes(normalized)) return "help";
    if (hasSave && ["3", "continue", "resume", "tiep", "choitiep"].includes(normalized)) return "continue";
    return null;
}

function parseDirection(input) {
    const normalized = normalizeText(input);

    if (["u", "up", "len", "tren", "huonglen"].includes(normalized)) return "u";
    if (["d", "down", "xuong", "duoi", "huongxuong"].includes(normalized)) return "d";
    if (["l", "left", "trai", "sangtrai"].includes(normalized)) return "l";
    if (["r", "right", "phai", "sangphai"].includes(normalized)) return "r";
    if (["quit", "stop", "thoat", "end"].includes(normalized)) return "quit";
    return null;
}

function getLargestTile(board) {
    return Math.max(...board.flat());
}

function formatCell(value) {
    const text = value === 0 ? "." : String(value);
    return text.padStart(4, " ");
}

function buildBoardText(state, note) {
    const border = "+------+------+------+------+";
    const rows = state.board.flatMap((row) => [
        border,
        `| ${row.map(formatCell).join(" | ")} |`
    ]);

    return [
        "2048",
        `Diem: ${state.score} | O lon nhat: ${getLargestTile(state.board)} | Luot: ${state.moves}`,
        note || "Reply u/d/l/r hoac len/xuong/trai/phai",
        ...rows,
        border
    ].join("\n");
}

function buildGuideText() {
    return [
        "2048",
        "1. Go /2048 new de bat dau van moi",
        "2. Reply huong di bang: u, d, l, r",
        "3. Ban cung co the nhap: len, xuong, trai, phai",
        "4. Go 'thoat' neu muon dung va xoa van choi hien tai",
        "Muc tieu: ghep cac o giong nhau de dat 2048",
        "",
        "Vi du:",
        "/2048 new",
        "Reply: trai"
    ].join("\n");
}

function buildMenuText(hasSave) {
    const lines = [
        "2048",
        "Reply lua chon:",
        "1. Choi moi",
        "2. Huong dan"
    ];

    if (hasSave) lines.push("3. Choi tiep");
    lines.push("", "Meo: ban co the go thang /2048 new hoac /2048 continue");
    lines.push("Vi du huong di: trai, phai, len, xuong");

    return lines.join("\n");
}

function sendTrackedMessage(api, payload, threadID, replyMessageID, replyData) {
    ensureReplyStore();
    return api.sendMessage(payload, threadID, (error, info) => {
        if (!error && info && info.messageID) {
            global.client.handleReply.push({
                name: module.exports.config.name,
                messageID: info.messageID,
                ...replyData
            });
        }
    }, replyMessageID);
}

function sendBoard(api, event, userID, note) {
    const state = loadState(userID);
    if (!state) {
        return api.sendMessage("Khong tim thay van 2048 dang luu. Hay chon choi moi.", event.threadID, event.messageID);
    }

    return sendTrackedMessage(
        api,
        buildBoardText(state, note),
        event.threadID,
        event.messageID,
        {
            author: userID,
            type: "play"
        }
    );
}

function startNewGame(api, event) {
    const state = createNewState();
    saveState(event.senderID, state);
    return sendBoard(api, event, event.senderID, "Reply u/d/l/r hoac len/xuong/trai/phai. Vi du: trai");
}

function continueGame(api, event) {
    if (!loadState(event.senderID)) {
        return api.sendMessage("Ban chua co van 2048 nao dang luu. Hay chon choi moi.", event.threadID, event.messageID);
    }

    return sendBoard(api, event, event.senderID, "Van dang choi cua ban day. Reply huong di de tiep tuc. Vi du: phai");
}

module.exports.onLoad = function () {
    fs.ensureDirSync(gameDir);
};

module.exports.run = async function ({ api, event, args }) {
    const hasSave = Boolean(loadState(event.senderID));
    const choice = parseMenuChoice(args[0], hasSave);

    if (choice === "new") return startNewGame(api, event);
    if (choice === "help") return api.sendMessage(buildGuideText(), event.threadID, event.messageID);
    if (choice === "continue") return continueGame(api, event);

    return sendTrackedMessage(
        api,
        buildMenuText(hasSave),
        event.threadID,
        event.messageID,
        {
            author: event.senderID,
            hasSave,
            type: "procedure"
        }
    );
};

module.exports.handleReply = async function ({ event, api, handleReply }) {
    if (event.senderID !== handleReply.author) return;

    try {
        if (handleReply.type === "procedure") {
            const choice = parseMenuChoice(event.body, handleReply.hasSave);
            if (!choice) {
                return api.sendMessage("Lua chon khong hop le. Reply 1, 2 hoac 3. Hoac go /2048 new.", event.threadID, event.messageID);
            }

            removeReply(handleReply.messageID);
            api.unsendMessage(handleReply.messageID);

            if (choice === "new") return startNewGame(api, event);
            if (choice === "help") return api.sendMessage(buildGuideText(), event.threadID, event.messageID);
            if (choice === "continue") return continueGame(api, event);
            return;
        }

        if (handleReply.type !== "play") return;

        const direction = parseDirection(event.body);
        if (!direction) {
            return api.sendMessage("Nhap u/d/l/r hoac len/xuong/trai/phai. Vi du: trai. Go 'thoat' de dung.", event.threadID, event.messageID);
        }

        removeReply(handleReply.messageID);
        api.unsendMessage(handleReply.messageID);

        if (direction === "quit") {
            deleteState(event.senderID);
            return api.sendMessage("Da dung van 2048 hien tai.", event.threadID, event.messageID);
        }

        const state = loadState(event.senderID);
        if (!state) {
            return api.sendMessage("Khong tim thay van 2048 dang luu. Hay choi moi.", event.threadID, event.messageID);
        }

        const result = applyMove(state.board, direction);
        if (!result.changed) {
            return sendBoard(api, event, event.senderID, "Nuoc di nay khong doi ban co. Thu huong khac nhe, vi du: len.");
        }

        const nextState = {
            board: result.board,
            score: state.score + result.gainedScore,
            moves: state.moves + 1
        };

        spawnTile(nextState.board);
        saveState(event.senderID, nextState);

        if (hasWinningTile(nextState.board)) {
            deleteState(event.senderID);
            return api.sendMessage(
                `${buildBoardText(nextState, "Ban da ghep duoc 2048. Chuc mung!")}\nChoi lai bang /2048 new`,
                event.threadID,
                event.messageID
            );
        }

        if (!canMove(nextState.board)) {
            deleteState(event.senderID);
            return api.sendMessage(
                `${buildBoardText(nextState, "Het nuoc di roi. Van choi ket thuc!")}\nChoi lai bang /2048 new`,
                event.threadID,
                event.messageID
            );
        }

        return sendBoard(api, event, event.senderID, "Reply huong tiep theo: u/d/l/r hoac len/xuong/trai/phai. Vi du: xuong");
    } catch (error) {
        return api.sendMessage(`Da co loi khi choi 2048: ${error.message || error}`, event.threadID, event.messageID);
    }
};
