// Ashen Ward Tactics — main.js
// One job: boot the game, own the screen state machine, run the loop, drive
// enemy turns on a timer, and wire mouse/keyboard input to the world.

import { GRID_H, GRID_W, TILE, VIEW_H, VIEW_W } from './config.js';
import { aliveUnits, attack, advanceTurn, createGame, currentUnit, enemyTakeTurn } from './world.js';
import { draw } from './render.js';
import { click, doPanelButton, key as handleKey, updateHover } from './input.js';
import { sfx } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shotName = params.get('shot');

const app = {
  screen: 'title',
  state: null,
  ui: {
    selected: null, hoverTile: null, cursor: null,
    aimMode: null, hoverMission: -1, missionRects: [], endRects: [],
    best: loadBest(),
  },
  lastEnemyStep: 0,
};

// ---- app actions (called by input.js) -------------------------------------

app.startMission = (index) => {
  app.state = createGame(index, seed + index * 101);
  app.screen = 'play';
  app.ui.aimMode = null;
  app.ui.selected = currentUnit(app.state);
  app.ui.cursor = app.ui.selected ? { x: app.ui.selected.x, y: app.ui.selected.y } : null;
  app.lastEnemyStep = 0;
};

app.restartMission = () => {
  if (app.state) app.startMission(app.state.missionIndex);
};

app.nextMission = () => {
  if (!app.state) return;
  const next = (app.state.missionIndex + 1) % 3;
  app.startMission(next);
};

app.toTitle = () => {
  app.screen = 'title';
  app.state = null;
  app.ui.selected = null;
  app.ui.aimMode = null;
};

app.pause = () => { if (app.screen === 'play') app.screen = 'pause'; };
app.resume = () => { if (app.screen === 'pause') app.screen = 'play'; };
app.showHelp = () => { app.prevScreen = app.screen; app.screen = 'help'; };
app.closeHelp = () => { app.screen = app.prevScreen || 'play'; };

app.attackTarget = (unit, x, y) => attack(app.state, unit, x, y);

app.afterPlayerAction = () => {
  // End the player's activation and hand the turn over.
  advanceTurn(app.state);
  app.ui.aimMode = null;
  const cur = currentUnit(app.state);
  if (cur && cur.side === 'ward') {
    app.ui.selected = cur;
    app.ui.cursor = { x: cur.x, y: cur.y };
  } else {
    app.ui.selected = cur;
  }
  app.lastEnemyStep = performance.now();
  checkPhaseSounds();
};

app.endPlayerTurn = () => {
  const cur = app.state && currentUnit(app.state);
  if (!cur || cur.side !== 'ward' || app.state.phase !== 'play') return;
  app.state.log.push(`${cur.name} ends the turn.`);
  app.afterPlayerAction();
};

app.cycleWarden = () => {
  const wardens = aliveUnits(app.state, 'ward');
  if (wardens.length === 0) return;
  const idx = wardens.indexOf(app.ui.selected);
  app.ui.selected = wardens[(idx + 1) % wardens.length];
  app.ui.cursor = { x: app.ui.selected.x, y: app.ui.selected.y };
  sfx.select();
};

app.panelButton = (id) => doPanelButton(app, id);

app.endButton = (label) => {
  if (label === 'Next Mission') app.nextMission();
  else if (label === 'Play Again' || label === 'Try Again') app.restartMission();
  else if (label === 'Title') app.toTitle();
};

function checkPhaseSounds() {
  if (!app.state) return;
  if (app.state.phase === 'victory') {
    sfx.victory();
    saveBest(`Mission ${app.state.missionIndex + 1} — ${app.state.round} rounds`);
    app.ui.best = loadBest();
  } else if (app.state.phase === 'defeat') {
    sfx.defeat();
  }
}

// Best score only; wrapped so a blocked storage never breaks the game.
function loadBest() {
  try {
    return localStorage.getItem('ashen-ward-best') || null;
  } catch {
    return null;
  }
}

function saveBest(text) {
  try {
    localStorage.setItem('ashen-ward-best', text);
  } catch {
    // ignore
  }
}

// ---- screenshot staging ----------------------------------------------------

if (shotName) {
  const staged = stageShot(shotName, seed);
  app.screen = staged.screen;
  app.state = staged.state;
  app.ui = { ...app.ui, ...staged.ui };
  draw(ctx, app.screen, app.state, app.ui, 0);
  document.title = `Ashen Ward Tactics — ${shotName}`;
} else {
  // ---- live game -----------------------------------------------------------
  function scaleCanvas() {
    const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
    canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
    canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
  }
  window.addEventListener('resize', scaleCanvas);
  scaleCanvas();

  function toCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((e.clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvasCoords(e);
    updateHover(app, p.x, p.y);
  });
  canvas.addEventListener('click', (e) => {
    const p = toCanvasCoords(e);
    click(app, p.x, p.y);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') e.preventDefault();
    handleKey(app, e.key);
  });

  // Enemy turns run on a timer so the player can watch them move and strike.
  function loop(now) {
    if (app.screen === 'play' && app.state && app.state.phase === 'play') {
      const cur = currentUnit(app.state);
      if (cur && cur.side === 'horde' && now - app.lastEnemyStep > 550) {
        enemyTakeTurn(app.state, cur);
        advanceTurn(app.state);
        app.lastEnemyStep = now;
        const next = currentUnit(app.state);
        if (next && next.side === 'ward') {
          app.ui.selected = next;
          app.ui.cursor = { x: next.x, y: next.y };
        }
        checkPhaseSounds();
      }
    }
    draw(ctx, app.screen, app.state, app.ui, now);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
