const SIZE = 6;
const MAX_OBSERVES = 3;
const STATES = ["W", "w", "Q", "b", "B"];
const BLACK = "black";
const WHITE = "white";
const PLAYER_LABEL = { black: "黒", white: "白" };
const STATE_BLACK_PROB = { B: 1, b: 0.75, Q: 0.5, w: 0.25, W: 0 };
const DIRECTIONS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

let board;
let currentPlayer;
let observesLeft;
let observeMode;
let gameOver;
let passStreak;
let placementCounts;

const els = {
  board: document.querySelector("#board"),
  turnIndicator: document.querySelector("#turnIndicator"),
  modeText: document.querySelector("#modeText"),
  blackExpected: document.querySelector("#blackExpected"),
  whiteExpected: document.querySelector("#whiteExpected"),
  quantumCount: document.querySelector("#quantumCount"),
  emptyCount: document.querySelector("#emptyCount"),
  blackObserves: document.querySelector("#blackObserves"),
  whiteObserves: document.querySelector("#whiteObserves"),
  observeButton: document.querySelector("#observeButton"),
  quantumPlaceButton: document.querySelector("#quantumPlaceButton"),
  passButton: document.querySelector("#passButton"),
  finalizeButton: document.querySelector("#finalizeButton"),
  newGameButton: document.querySelector("#newGameButton"),
  logList: document.querySelector("#logList"),
  resultOverlay: document.querySelector("#resultOverlay"),
  resultTitle: document.querySelector("#resultTitle"),
  resultScore: document.querySelector("#resultScore"),
  closeResultButton: document.querySelector("#closeResultButton"),
  restartResultButton: document.querySelector("#restartResultButton"),
};

function createInitialBoard() {
  const next = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  next[2][2] = "W";
  next[2][3] = "B";
  next[3][2] = "B";
  next[3][3] = "W";
  return next;
}

function resetGame() {
  board = createInitialBoard();
  currentPlayer = BLACK;
  observesLeft = { black: MAX_OBSERVES, white: MAX_OBSERVES };
  observeMode = false;
  gameOver = false;
  passStreak = 0;
  placementCounts = { black: 0, white: 0 };
  els.logList.innerHTML = "";
  els.resultOverlay.classList.add("hidden");
  addLog("新しい試合を開始。黒の手番です。");
  render();
}

function inBounds(row, col) {
  return row >= 0 && row < SIZE && col >= 0 && col < SIZE;
}

function isOpponentSide(state, player) {
  if (!state) return false;
  if (state === "Q") return true;
  return player === BLACK ? state === "W" || state === "w" : state === "B" || state === "b";
}

function isOwnSide(state, player) {
  if (!state) return false;
  return player === BLACK ? state === "B" || state === "b" : state === "W" || state === "w";
}

function isQuantum(state) {
  return state === "b" || state === "Q" || state === "w";
}

function getCaptures(row, col, player) {
  if (board[row][col] !== null) return [];
  const captures = [];

  for (const [dr, dc] of DIRECTIONS) {
    const line = [];
    let r = row + dr;
    let c = col + dc;

    while (inBounds(r, c) && isOpponentSide(board[r][c], player)) {
      line.push([r, c]);
      r += dr;
      c += dc;
    }

    if (line.length > 0 && inBounds(r, c) && isOwnSide(board[r][c], player)) {
      captures.push(...line);
    }
  }

  return captures;
}

function getLegalMoves(player) {
  const moves = [];
  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const captures = getCaptures(row, col, player);
      if (captures.length > 0) {
        moves.push({ row, col, captures });
      }
    }
  }
  return moves;
}

function tiltState(state, player) {
  const index = STATES.indexOf(state);
  if (index === -1) return state;
  const nextIndex = player === BLACK ? Math.min(index + 1, STATES.length - 1) : Math.max(index - 1, 0);
  return STATES[nextIndex];
}

function placeStone(row, col) {
  if (gameOver || observeMode) return;
  if (isQuantumPlacementTurn()) {
    placeQuantumStone(row, col);
    return;
  }

  const captures = getCaptures(row, col, currentPlayer);
  if (captures.length === 0) return;

  board[row][col] = currentPlayer === BLACK ? "B" : "W";
  for (const [r, c] of captures) {
    board[r][c] = captureState(board[r][c], currentPlayer);
  }

  addLog(`${PLAYER_LABEL[currentPlayer]}が ${formatPos(row, col)} に通常石を配置。${captures.length} 個の石に干渉しました。`);
  placementCounts[currentPlayer] += 1;
  passStreak = 0;
  switchTurn();
}

function placeQuantumStone(row, col) {
  if (board[row][col] !== null) return;
  board[row][col] = "Q";
  addLog(`${PLAYER_LABEL[currentPlayer]}が ${formatPos(row, col)} に量子石を配置。まだ白黒どちらにも影響しません。`);
  placementCounts[currentPlayer] += 1;
  passStreak = 0;
  switchTurn();
}

function isQuantumPlacementTurn() {
  return placementCounts[currentPlayer] % 2 === 1;
}

function captureState(state, player) {
  if (isQuantum(state)) return tiltState(state, player);
  return player === BLACK ? "B" : "W";
}

function observeStone(row, col) {
  if (gameOver || !observeMode || observesLeft[currentPlayer] <= 0 || !isQuantum(board[row][col])) return;
  const before = board[row][col];
  const blackProbability = STATE_BLACK_PROB[before];
  const result = Math.random() < blackProbability ? "B" : "W";
  board[row][col] = result;
  observesLeft[currentPlayer] -= 1;
  observeMode = false;
  addLog(`${PLAYER_LABEL[currentPlayer]}が ${formatPos(row, col)} の ${before} を観測。${result} に確定。`);
  passStreak = 0;
  switchTurn();
}

function passTurn() {
  if (gameOver) return;
  const legalMoves = getLegalMoves(currentPlayer);
  const canObserve = observesLeft[currentPlayer] > 0 && countQuantum() > 0;
  if (legalMoves.length > 0 || canObserve) return;
  addLog(`${PLAYER_LABEL[currentPlayer]}は行動できないためパス。`);
  passStreak += 1;
  if (passStreak >= 2) {
    finalizeGame();
    return;
  }
  switchTurn();
}

function switchTurn() {
  currentPlayer = currentPlayer === BLACK ? WHITE : BLACK;
  observeMode = false;

  if (isBoardFull()) {
    finalizeGame();
    return;
  }

  const legalMoves = getLegalMoves(currentPlayer);
  const canObserve = !isQuantumPlacementTurn() && observesLeft[currentPlayer] > 0 && countQuantum() > 0;
  if (!isQuantumPlacementTurn() && legalMoves.length === 0 && !canObserve) {
    addLog(`${PLAYER_LABEL[currentPlayer]}は行動できません。パスしてください。`);
  }

  render();
}

function finalizeGame() {
  if (gameOver) return;
  let observed = 0;
  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const state = board[row][col];
      if (isQuantum(state)) {
        board[row][col] = Math.random() < STATE_BLACK_PROB[state] ? "B" : "W";
        observed += 1;
      }
    }
  }

  gameOver = true;
  observeMode = false;
  const score = countFinalScore();
  const winner = score.black === score.white ? "引き分け" : score.black > score.white ? "黒の勝ち" : "白の勝ち";
  addLog(`一括観測で ${observed} 個の石が確定。${winner}。`);
  render();
  showResult(winner, score, observed);
}

function showResult(winner, score, observed) {
  els.resultTitle.textContent = winner;
  els.resultScore.textContent = `黒 ${score.black} : 白 ${score.white}。一括観測した量子石は ${observed} 個です。`;
  els.resultOverlay.classList.remove("hidden");
}

function getScore() {
  let black = 0;
  let white = 0;
  let quantum = 0;
  let empty = 0;

  for (const row of board) {
    for (const state of row) {
      if (!state) {
        empty += 1;
        continue;
      }
      const blackProbability = STATE_BLACK_PROB[state];
      black += blackProbability;
      white += 1 - blackProbability;
      if (isQuantum(state)) quantum += 1;
    }
  }

  return { black, white, quantum, empty };
}

function countFinalScore() {
  let black = 0;
  let white = 0;
  for (const row of board) {
    for (const state of row) {
      if (state === "B") black += 1;
      if (state === "W") white += 1;
    }
  }
  return { black, white };
}

function countQuantum() {
  return getScore().quantum;
}

function isBoardFull() {
  return getScore().empty === 0;
}

function formatScore(value) {
  return value.toFixed(2);
}

function formatPos(row, col) {
  return `${String.fromCharCode(65 + col)}${row + 1}`;
}

function addLog(message) {
  const li = document.createElement("li");
  li.textContent = message;
  els.logList.prepend(li);
  while (els.logList.children.length > 8) {
    els.logList.removeChild(els.logList.lastChild);
  }
}

function render() {
  const legalMoves = getLegalMoves(currentPlayer);
  const quantumTurn = isQuantumPlacementTurn();
  const legalKeySet = new Set(legalMoves.map((move) => `${move.row},${move.col}`));
  const score = getScore();

  els.board.innerHTML = "";
  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const cell = document.createElement("button");
      const state = board[row][col];
      const key = `${row},${col}`;
      cell.type = "button";
      cell.className = "cell";
      cell.setAttribute("role", "gridcell");
      cell.setAttribute("aria-label", `${formatPos(row, col)} ${state || "空き"}`);

      if (!gameOver && !observeMode && quantumTurn && state === null) {
        cell.classList.add("legal");
        cell.addEventListener("click", () => placeStone(row, col));
      } else if (!gameOver && !observeMode && !quantumTurn && legalKeySet.has(key)) {
        cell.classList.add("legal");
        cell.addEventListener("click", () => placeStone(row, col));
      } else if (!gameOver && observeMode && isQuantum(state)) {
        cell.classList.add("observable");
        cell.addEventListener("click", () => observeStone(row, col));
      } else {
        cell.disabled = true;
      }

      if (state) {
        const stone = document.createElement("span");
        stone.className = `stone state-${state}`;
        stone.textContent = state;
        cell.append(stone);
      }

      els.board.append(cell);
    }
  }

  const turnClass = currentPlayer === BLACK ? "black" : "white";
  els.turnIndicator.innerHTML = `<span class="turn-stone ${turnClass}" aria-hidden="true"></span><strong>${PLAYER_LABEL[currentPlayer]}</strong>`;
  els.modeText.textContent = gameOver ? "終了" : observeMode ? "観測" : quantumTurn ? "量子配置" : "通常配置";
  els.blackExpected.textContent = formatScore(score.black);
  els.whiteExpected.textContent = formatScore(score.white);
  els.quantumCount.textContent = String(score.quantum);
  els.emptyCount.textContent = String(score.empty);
  renderObserveDots(els.blackObserves, observesLeft.black);
  renderObserveDots(els.whiteObserves, observesLeft.white);

  const canObserve = !gameOver && !quantumTurn && observesLeft[currentPlayer] > 0 && score.quantum > 0;
  els.observeButton.disabled = !canObserve;
  els.observeButton.classList.toggle("active", observeMode);
  els.observeButton.textContent = observeMode ? "配置モードへ" : "観測モード";
  els.quantumPlaceButton.disabled = true;
  els.quantumPlaceButton.classList.toggle("active", quantumTurn && !gameOver);
  els.quantumPlaceButton.textContent = quantumTurn ? "量子石配置中" : "次は通常石";

  const canAct = quantumTurn ? score.empty > 0 : legalMoves.length > 0 || canObserve;
  els.passButton.disabled = gameOver || canAct;
  els.finalizeButton.disabled = gameOver || score.quantum === 0;
}

function renderObserveDots(target, left) {
  target.innerHTML = "";
  for (let i = 0; i < MAX_OBSERVES; i += 1) {
    const dot = document.createElement("span");
    dot.className = `dot${i >= left ? " used" : ""}`;
    target.append(dot);
  }
}

els.observeButton.addEventListener("click", () => {
  if (gameOver || observesLeft[currentPlayer] <= 0 || countQuantum() === 0) return;
  if (isQuantumPlacementTurn()) return;
  observeMode = !observeMode;
  render();
});

els.quantumPlaceButton.addEventListener("click", () => {
  render();
});

els.passButton.addEventListener("click", passTurn);
els.finalizeButton.addEventListener("click", finalizeGame);
els.newGameButton.addEventListener("click", resetGame);
els.closeResultButton.addEventListener("click", () => els.resultOverlay.classList.add("hidden"));
els.restartResultButton.addEventListener("click", resetGame);

resetGame();
