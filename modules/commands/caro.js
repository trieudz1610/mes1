module.exports.config = {
    name: "caro",
    version: "2.0.0",
    hasPermssion: 0,
    credits: "vtr remake + Codex",
    description: "Caro 2 nguoi, reply toa do de danh",
    commandCategory: "Tr\u00f2 Ch\u01a1i",
    usages: "[@tag|clear|help]",
    cooldowns: 5
};

const BOARD_SIZE = 10;
const WIN_LENGTH = 5;

function ensureGameStore() {
    if (!global.game) global.game = {};
}

function getPlayerName(userID) {
    return global.data.userName.get(String(userID)) || `UID ${userID}`;
}

function removeReply(messageID) {
    global.client.handleReply = global.client.handleReply.filter((item) => item.messageID !== messageID);
}

function createBoard(size) {
    return Array.from({ length: size }, () => Array(size).fill("."));
}

function isBoardFull(board) {
    return board.every((row) => row.every((cell) => cell !== "."));
}

function parseMoveInput(body, size) {
    const raw = String(body || "").trim();
    if (!raw) return null;

    const parts = raw.split(/[\s,\/-]+/).filter(Boolean);
    if (parts.length < 2) return null;

    const x = parseInt(parts[0], 10);
    const y = parseInt(parts[1], 10);
    if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
    if (x < 1 || y < 1 || x > size || y > size) return null;

    return {
        col: x - 1,
        row: y - 1
    };
}

function renderBoard(board) {
    const header = ["   "];

    for (let col = 1; col <= board.length; col += 1) {
        header.push(String(col).padStart(2, " "));
    }

    const lines = [header.join(" ")];

    for (let row = 0; row < board.length; row += 1) {
        lines.push(`${String(row + 1).padStart(2, " ")} ${board[row].map((cell) => cell.padStart(2, " ")).join(" ")}`);
    }

    return lines.join("\n");
}

function countDirection(board, row, col, mark, rowStep, colStep) {
    let total = 0;
    let currentRow = row + rowStep;
    let currentCol = col + colStep;

    while (
        currentRow >= 0 &&
        currentRow < board.length &&
        currentCol >= 0 &&
        currentCol < board.length &&
        board[currentRow][currentCol] === mark
    ) {
        total += 1;
        currentRow += rowStep;
        currentCol += colStep;
    }

    return total;
}

function checkWin(board, row, col, mark) {
    const directions = [
        [[0, 1], [0, -1]],
        [[1, 0], [-1, 0]],
        [[1, 1], [-1, -1]],
        [[1, -1], [-1, 1]]
    ];

    return directions.some((direction) => {
        const total =
            1 +
            countDirection(board, row, col, mark, direction[0][0], direction[0][1]) +
            countDirection(board, row, col, mark, direction[1][0], direction[1][1]);
        return total >= WIN_LENGTH;
    });
}

function buildGuideText() {
    return [
        "CARO",
        "1. Go /caro @ten de tao van moi",
        "2. Nguoi choi X danh truoc",
        "3. Reply toa do theo dang X Y hoac X,Y",
        "4. Danh 5 quan lien tiep de thang",
        "",
        "Vi du:",
        "/caro @ban",
        "Reply: 3 5",
        "",
        "Neu muon xoa van hien tai: /caro clear"
    ].join("\n");
}

function buildBoardMessage(game, extraText) {
    const currentPlayer = game.turn;
    const currentMark = game.marks[currentPlayer];
    const currentName = getPlayerName(currentPlayer);

    return [
        extraText,
        `Ban co ${BOARD_SIZE}x${BOARD_SIZE}. Danh ${WIN_LENGTH} quan lien tiep la thang.`,
        `Luot hien tai: ${currentName} (${currentMark})`,
        "Nhap theo dang: X Y hoac X,Y. Vi du: 3 5",
        "",
        renderBoard(game.board)
    ].join("\n");
}

function sendGameState(api, threadID, replyState, extraText, messageID) {
    removeReply(replyState.messageID);

    return api.sendMessage(buildBoardMessage(replyState.game, extraText), threadID, (error, info) => {
        global.client.handleReply.push({
            name: module.exports.config.name,
            messageID: info.messageID,
            threadID,
            game: replyState.game
        });
    }, messageID);
}

module.exports.run = async function ({ event, api, args }) {
    ensureGameStore();

    const { threadID, senderID, messageID, mentions } = event;
    const existingGame = global.game[threadID];

    if (String(args[0] || "").trim().toLowerCase() === "clear") {
        if (!existingGame) {
            return api.sendMessage("Nhom nay chua co van caro nao dang choi.", threadID, messageID);
        }

        if (String(existingGame.author) !== String(senderID)) {
            return api.sendMessage("Chi nguoi tao van moi duoc clear van caro nay.", threadID, messageID);
        }

        delete global.game[threadID];
        return api.sendMessage("Da clear van caro hien tai.", threadID, messageID);
    }

    if (String(args[0] || "").trim().toLowerCase() === "help") {
        return api.sendMessage(buildGuideText(), threadID, messageID);
    }

    if (existingGame) {
        return api.sendMessage("Nhom nay dang co van caro roi. Reply toa do de choi tiep, hoac dung /caro clear neu muon tao van moi.", threadID, messageID);
    }

    const player2 = Object.keys(mentions || {})[0];
    if (!player2) {
        return api.sendMessage("Hay tag nguoi ban muon choi cung. Vi du: /caro @ten\nNeu can huong dan, go /caro help", threadID, messageID);
    }

    if (String(player2) === String(senderID)) {
        return api.sendMessage("Ban khong the tu dau voi chinh minh.", threadID, messageID);
    }

    const game = {
        author: String(senderID),
        size: BOARD_SIZE,
        board: createBoard(BOARD_SIZE),
        marks: {
            [String(senderID)]: "X",
            [String(player2)]: "O"
        },
        players: [String(senderID), String(player2)],
        turn: String(senderID)
    };

    global.game[threadID] = game;

    return api.sendMessage(
        buildBoardMessage(game, `Da tao van caro cho ${getPlayerName(senderID)} va ${getPlayerName(player2)}. X se danh truoc.`),
        threadID,
        (error, info) => {
            global.client.handleReply.push({
                name: module.exports.config.name,
                messageID: info.messageID,
                threadID,
                game
            });
        },
        messageID
    );
};

module.exports.handleReply = async function ({ handleReply, event, api }) {
    ensureGameStore();

    const { threadID, senderID, messageID, body } = event;
    const game = global.game[threadID];

    if (!game || !handleReply.game) return;
    if (!game.players.includes(String(senderID))) return;

    if (String(game.turn) !== String(senderID)) {
        return api.sendMessage(`Chua toi luot ban. Dang la luot cua ${getPlayerName(game.turn)}.`, threadID, messageID);
    }

    const normalized = String(body || "").trim().toLowerCase();
    if (["stop", "quit", "thoat", "dung"].includes(normalized)) {
        if (String(game.author) !== String(senderID)) {
            return api.sendMessage("Chi nguoi tao van moi co the dung van bang lenh nay.", threadID, messageID);
        }

        delete global.game[threadID];
        removeReply(handleReply.messageID);
        return api.sendMessage("Da dung van caro hien tai.", threadID, messageID);
    }

    const move = parseMoveInput(body, game.size);
    if (!move) {
        return api.sendMessage("Nhap toa do theo dang X Y hoac X,Y. Vi du: 3 5", threadID, messageID);
    }

    if (game.board[move.row][move.col] !== ".") {
        return api.sendMessage("O nay da duoc danh roi, thu o khac nhe.", threadID, messageID);
    }

    const mark = game.marks[String(senderID)];
    game.board[move.row][move.col] = mark;

    api.unsendMessage(handleReply.messageID);

    if (checkWin(game.board, move.row, move.col, mark)) {
        delete global.game[threadID];
        removeReply(handleReply.messageID);
        return api.sendMessage(
            [
                `${getPlayerName(senderID)} (${mark}) da thang!`,
                "",
                renderBoard(game.board)
            ].join("\n"),
            threadID,
            messageID
        );
    }

    if (isBoardFull(game.board)) {
        delete global.game[threadID];
        removeReply(handleReply.messageID);
        return api.sendMessage(
            [
                "Ban co hoa roi.",
                "",
                renderBoard(game.board)
            ].join("\n"),
            threadID,
            messageID
        );
    }

    game.turn = game.players.find((player) => player !== String(senderID));
    return sendGameState(
        api,
        threadID,
        handleReply,
        `${getPlayerName(senderID)} vua danh ${move.col + 1} ${move.row + 1}.`,
        messageID
    );
};
