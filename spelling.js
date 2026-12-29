// --- Profile-scoped storage helpers ---
function _spKey(base) { return typeof ProfileManager !== 'undefined' ? ProfileManager.getKey(base) : base; }

// Each recording belongs to a specific dictionary entry, including duplicate spellings.
const clips = new Map(Object.values(DICTIONARY).flat().map((word, i) => [word, BEE_AUDIO[i]]));
const wordClip = () => 'words-' + clips.get(currentWordObj)[0];
const spellingClip = () => 'spelled-' + clips.get(currentWordObj)[3];
const narrator = new Audio();
let cancelLine;
let sequence = 0;

function playClip(file) {
  return new Promise(resolve => {
    const finish = ok => {
      clearTimeout(timer);
      narrator.onended = narrator.onerror = null;
      cancelLine = null;
      resolve(ok);
    };
    const timer = setTimeout(() => { narrator.pause(); finish(false); }, 15000);
    cancelLine = () => { narrator.pause(); finish(false); };
    narrator.onended = () => finish(true);
    narrator.onerror = () => finish(false);
    narrator.src = '/sounds/v1/bee/' + file + '.mp3';
    narrator.play().catch(() => { if (cancelLine === cancel) finish(false); });
    const cancel = cancelLine;
  });
}

async function playNarrator(files, displayText) {
  const turn = ++sequence;
  cancelLine?.();
  const label = document.getElementById('announcerText');
  label.innerText = displayText;
  for (const file of [files].flat()) {
    const played = await playClip(file);
    if (sequence !== turn) return false;
    if (!played) label.innerText = 'Audio unavailable. Tap Say Word to try again.';
  }
  return true;
}

function nameForMarkup(name) {
  const span = document.createElement('span');
  span.textContent = name;
  return span.innerHTML;
}

// --- Game Logic Engine ---
let players = [];
let totalRounds = 5;
let difficultyStr = 'Easy';
let currentRound = 1;
let currentPlayerIndex = 0;
let currentWordObj = null;
let remainingWords = [];
let inSuddenDeath = false;
let isFirstTurn = true;
let timerEnabled = false;
let turnTimer = null;

// DOM Elements
const lobbyScreen = document.getElementById('lobbyScreen');
const gameScreen = document.getElementById('gameScreen');
const winScreen = document.getElementById('winScreen');
const playerInputsDiv = document.getElementById('playerInputs');
const btnAddPlayer = document.getElementById('btnAddPlayer');
const btnStart = document.getElementById('btnStart');

const btnSayWord = document.getElementById('btnSayWord');
const btnSayDef = document.getElementById('btnSayDef');
const btnSaySent = document.getElementById('btnSaySent');
const spellingInput = document.getElementById('spellingInput');
const btnSubmitSpell = document.getElementById('btnSubmitSpell');
const spellingForm = document.getElementById('spellingForm');

const activePlayerNameText = document.getElementById('activePlayerName');
const roundIndicator = document.getElementById('roundIndicator');
const scoreboard = document.getElementById('scoreboard');
const scoreList = document.getElementById('scoreList');
const stageBg = document.querySelector('.stage-bg');

function renderHallOfFame() {
  const hof = Object.assign(Object.create(null), JSON.parse(localStorage.getItem(_spKey('spellingHallOfFame')) || '{}'));
  const hofKeys = Object.keys(hof);
  const container = document.getElementById('hallOfFameContainer');
  const list = document.getElementById('hofList');
  if (hofKeys.length === 0) {
    if (container) container.classList.add('hidden');
    return;
  }
  if (container) container.classList.remove('hidden');
  
  const sorted = hofKeys.map(k => ({name: k, ...hof[k]})).sort((a,b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    return b.highestScore - a.highestScore;
  });
  
  if (list) {
    list.innerHTML = sorted.slice(0, 5).map(p => `
      <li class="hof-item">
        <span class="hof-name">${nameForMarkup(p.name)}</span>
        <span class="hof-stats">🏆 ${p.wins} <span style="color: rgba(255,255,255,0.3); margin: 0 4px;">|</span> ⭐ ${p.highestScore}</span>
      </li>
    `).join('');
  }
}
renderHallOfFame();

// Lobby logic
btnAddPlayer.addEventListener('click', () => {
  if (playerInputsDiv.children.length >= 6) return;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'input-modern p-input';
  input.placeholder = `Player ${playerInputsDiv.children.length + 1}`;
  playerInputsDiv.appendChild(input);
});

btnStart.addEventListener('click', () => {
  players = [];
  document.querySelectorAll('.p-input').forEach(inp => {
    let val = inp.value.trim().slice(0, 40);
    if (val) players.push({ name: val, score: 0, correct: 0 });
  });
  
  if (players.length < 1) {
    alert("Please add at least one player.");
    return;
  }

  difficultyStr = document.getElementById('difficultySelect').value;
  totalRounds = parseInt(document.getElementById('roundsSelect').value);

  // Initialize fresh, unrepeated word pool preventing repeats in memory
  let history = JSON.parse(localStorage.getItem(_spKey('spellingUsedWords')) || '[]');
  remainingWords = DICTIONARY[difficultyStr].filter(ob => !history.includes(ob.word));
  
  if (remainingWords.length === 0) {
      // Emergency reset if dictionary fully exhausted
      const currentTierWords = DICTIONARY[difficultyStr].map(i => i.word);
      history = history.filter(w => !currentTierWords.includes(w));
      localStorage.setItem(_spKey('spellingUsedWords'), JSON.stringify(history));
      remainingWords = [...DICTIONARY[difficultyStr]];
  }

  currentRound = 1;
  currentPlayerIndex = 0;
  inSuddenDeath = false;
  isFirstTurn = true;
  timerEnabled = document.getElementById('timerToggle').checked;
  document.getElementById('sdWarning').classList.add('hidden');
  document.getElementById('diffText').innerText = difficultyStr + ' Difficulty';
  
  lobbyScreen.classList.remove('active');
  gameScreen.classList.add('active');
  scoreboard.classList.remove('hidden');
  
  updateScoreboard();
  startTurn();
});

function updateScoreboard() {
  // Sort by decending score
  const sorted = [...players].sort((a,b) => b.score - a.score);
  scoreList.innerHTML = sorted.map((p, i) => `
    <li>
      <span class="score-name">${i+1}. ${nameForMarkup(p.name)}</span>
      <span class="score-pts">${p.score} pts</span>
    </li>
  `).join('');
}

function disableInputs() {
  btnSayWord.disabled = true;
  btnSayDef.disabled = true;
  btnSaySent.disabled = true;
  spellingInput.disabled = true;
  btnSubmitSpell.disabled = true;
}

function enableInputs() {
  btnSayWord.disabled = false;
  btnSayDef.disabled = false;
  btnSaySent.disabled = false;
  spellingInput.disabled = false;
  btnSubmitSpell.disabled = false;
  setTimeout(() => {
    spellingInput.focus();
    // On mobile, scroll the input into view above the on-screen keyboard
    setTimeout(() => spellingInput.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300);
  }, 100);

  if (timerEnabled && turnTimer === null) {
    document.getElementById('timerContainer').classList.add('active');
    setTimeout(() => { 
      document.getElementById('timerFill').style.transition = 'width 30s linear'; 
      document.getElementById('timerFill').style.width = '0%'; 
    }, 50);
    
    let timeElapsed = 0;
    turnTimer = setInterval(async () => {
      timeElapsed++;
      if (timeElapsed >= 30) {
        clearInterval(turnTimer);
        turnTimer = null;
        await failPlayerDueToTime();
      }
    }, 1000);
  }
}

async function failPlayerDueToTime() {
    disableInputs();
    stageBg.classList.add('wrong');
    
    if (inSuddenDeath) {
       players[currentPlayerIndex].eliminated = true;
    }

    await playNarrator(
      ['timeout', spellingClip()],
      `Time's up! The word was: ${currentWordObj.word}`
    );
    advanceState();
}

async function startTurn() {
  if (turnTimer) {
     clearInterval(turnTimer);
     turnTimer = null;
  }
  document.getElementById('timerContainer').classList.remove('active');
  document.getElementById('timerFill').style.transition = 'none';
  document.getElementById('timerFill').style.width = '100%';

  disableInputs();
  spellingInput.value = '';
  spellingInput.classList.remove('wrong-shake');
  stageBg.classList.remove('correct','wrong');

  const player = players[currentPlayerIndex];
  activePlayerNameText.innerText = player.name;
  
  // Animation pop
  activePlayerNameText.classList.remove('name-pop');
  void activePlayerNameText.offsetWidth; // trigger reflow
  activePlayerNameText.classList.add('name-pop');
  
  if (!inSuddenDeath) {
    roundIndicator.querySelector('span').innerText = `Round ${currentRound} / ${totalRounds}`;
  } else {
    roundIndicator.querySelector('span').innerText = `Tie Breaker`;
  }

  // Select random word without repeating
  if (remainingWords.length === 0) {
      let historyObj = JSON.parse(localStorage.getItem(_spKey('spellingUsedWords')) || '[]');
      const tierWds = DICTIONARY[difficultyStr].map(i => i.word);
      historyObj = historyObj.filter(w => !tierWds.includes(w));
      localStorage.setItem(_spKey('spellingUsedWords'), JSON.stringify(historyObj));
      remainingWords = [...DICTIONARY[difficultyStr]]; // Refill if exhausted
  }
  const ranIndex = Math.floor(Math.random() * remainingWords.length);
  currentWordObj = remainingWords.splice(ranIndex, 1)[0];

  let currentHistory = JSON.parse(localStorage.getItem(_spKey('spellingUsedWords')) || '[]');
  if (!currentHistory.includes(currentWordObj.word)) {
      currentHistory.push(currentWordObj.word);
      localStorage.setItem(_spKey('spellingUsedWords'), JSON.stringify(currentHistory));
  }

  // Keep the player name on the device. Only generic game cues are recorded.
  const queue = [wordClip()];
  let text = player.name + ', your word is...';
  if (isFirstTurn) {
    queue.unshift('first');
    text = player.name + ', step up to the podium!';
    isFirstTurn = false;
  } else if (inSuddenDeath && players.filter(p => !p.eliminated).length === 1) {
    queue.unshift('last');
    text = player.name + ', spell this right to win!';
  }
  if (!await playNarrator(queue, text)) return;
  enableInputs();
}

btnSayWord.addEventListener('click', async () => {
  disableInputs();
  if (!await playNarrator(wordClip(), 'The word is...')) return;
  enableInputs();
});

btnSayDef.addEventListener('click', async () => {
  disableInputs();
  if (!await playNarrator('definitions-' + clips.get(currentWordObj)[1], 'Definition: ' + currentWordObj.def)) return;
  enableInputs();
});

btnSaySent.addEventListener('click', async () => {
  disableInputs();
  if (!await playNarrator('sentences-' + clips.get(currentWordObj)[2], 'Listen to the sentence...')) return;
  enableInputs();
});

spellingForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const guess = spellingInput.value.trim().toLowerCase();
  
  if (!guess) return;

  if (turnTimer) {
      clearInterval(turnTimer);
      turnTimer = null;
  }
  document.getElementById('timerFill').style.transition = 'none';

  disableInputs();

  if (guess === currentWordObj.word.toLowerCase()) {
    // Correct
    stageBg.classList.add('correct');
    
    // Fair, equal points
    let earned = 1;
    players[currentPlayerIndex].score += earned;
    players[currentPlayerIndex].correct++;
    updateScoreboard();

    await playNarrator(
      'correct',
      `Correct! +1 pt`
    );
    
  } else {
    // Wrong
    stageBg.classList.add('wrong');
    // Animate shaking input (we can add a keyframe later if we want)
    
    if (inSuddenDeath) {
       players[currentPlayerIndex].eliminated = true;
    }

    await playNarrator(
      ['wrong', spellingClip()],
      `Incorrect! The spelling was: ${currentWordObj.word}`
    );
  }

  advanceState();
});

async function advanceState() {
  // Advance state
  do {
    currentPlayerIndex++;
    if (currentPlayerIndex >= players.length) {
      currentPlayerIndex = 0;
      
      if (inSuddenDeath) {
         let activeCount = players.filter(p => !p.eliminated).length;
         if (activeCount <= 1) {
            showWinScreen();
            return;
         }
      } else {
         currentRound++;
      }
    }
  } while (inSuddenDeath && players[currentPlayerIndex].eliminated);

  if (!inSuddenDeath && currentRound > totalRounds) {
     const highestScore = Math.max(...players.map(p => p.score));
     const tied = players.filter(p => p.score === highestScore);
     if (tied.length > 1) {
         inSuddenDeath = true;
         // Mark offline players
         players.forEach(p => { p.eliminated = !tied.includes(p); });
         
         // Fix indexing on jump
         currentPlayerIndex = players.findIndex(p => !p.eliminated);
         
         // Increase difficulty
         if (difficultyStr === 'Easy') difficultyStr = 'Medium';
         else if (difficultyStr === 'Medium') difficultyStr = 'Hard';
         else if (difficultyStr === 'Hard') difficultyStr = 'SpellingBee';
         
         let hist = JSON.parse(localStorage.getItem(_spKey('spellingUsedWords')) || '[]');
         remainingWords = DICTIONARY[difficultyStr].filter(ob => !hist.includes(ob.word));
         
         if (remainingWords.length === 0) {
             const sdTierWords = DICTIONARY[difficultyStr].map(i => i.word);
             hist = hist.filter(w => !sdTierWords.includes(w));
             localStorage.setItem(_spKey('spellingUsedWords'), JSON.stringify(hist));
             remainingWords = [...DICTIONARY[difficultyStr]];
         }
         document.getElementById('diffText').innerText = difficultyStr + " Difficulty";
         document.getElementById('sdWarning').classList.remove('hidden');
         await playNarrator('tie', "TIE! Sudden Death!");
     } else {
         showWinScreen();
         return;
     }
  }

  // Small delay before next turn
  setTimeout(() => {
    startTurn();
  }, 1500);
}

function showWinScreen() {
  gameScreen.classList.remove('active');
  scoreboard.classList.add('hidden');
  winScreen.classList.add('active');

  const sorted = [...players].sort((a,b) => b.score - a.score);
  
  // Save to Hall of Fame
  if (players.length === 1) window.FamilyRecords?.best('spelling', players[0].correct);
  const hof = Object.assign(Object.create(null), JSON.parse(localStorage.getItem(_spKey('spellingHallOfFame')) || '{}'));
  const topScore = sorted[0].score;
  const winners = sorted.filter(p => p.score === topScore);
  
  players.forEach(p => {
    if (!hof[p.name]) hof[p.name] = { wins: 0, highestScore: 0, totalCorrect: 0 };
    if (p.score > hof[p.name].highestScore) hof[p.name].highestScore = p.score;
    // Add correct words
    hof[p.name].totalCorrect += p.correct;
  });
  winners.forEach(w => {
    hof[w.name].wins += 1;
  });
  localStorage.setItem(_spKey('spellingHallOfFame'), JSON.stringify(hof));
  
  let html = `<h2 class="win-title">Championship Over!</h2>
              <div class="final-results">`;
  
  sorted.forEach((p, i) => {
    let placeClass = i === 0 ? 'first-place' : '';
    let medal = i === 0 ? '🏆 1st' : i === 1 ? '🥈 2nd' : i === 2 ? '🥉 3rd' : `${i+1}th`;
    html += `
      <div class="result-item ${placeClass}">
        <span>${medal} - ${nameForMarkup(p.name)}</span>
        <span class="result-points">${p.score} pts</span>
      </div>`;
  });

  html += `</div>
           <button class="btn btn-start" onclick="location.reload()">Play Again</button>
           <a href="index.html" class="btn-back" style="display:block; margin-top:15px;">← Back to Hub</a>`;
           
  document.getElementById('winCard').innerHTML = html;
  
  // Play Fanfare Audio Synth
  try {
    const actx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.connect(gain);
    gain.connect(actx.destination);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, actx.currentTime); // C5
    osc.frequency.setValueAtTime(659.25, actx.currentTime + 0.15); // E5
    osc.frequency.setValueAtTime(783.99, actx.currentTime + 0.3); // G5
    osc.frequency.setValueAtTime(1046.50, actx.currentTime + 0.45); // C6
    gain.gain.setValueAtTime(0, actx.currentTime);
    gain.gain.linearRampToValueAtTime(0.3, actx.currentTime + 0.1);
    gain.gain.linearRampToValueAtTime(0.3, actx.currentTime + 0.8);
    gain.gain.linearRampToValueAtTime(0, actx.currentTime + 1.2);
    osc.start();
    osc.stop(actx.currentTime + 1.2);
  } catch(e) {}

  if(sorted.length > 0) {
    playNarrator(
      'win',
      `Congratulations to ${sorted[0].name}!`
    );
  }
}
