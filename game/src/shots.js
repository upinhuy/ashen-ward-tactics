// Ashen Ward Tactics — shots.js
// One job: deterministic staging for screenshots. From a fixed seed it plays
// the real game forward with the autopilot, then arranges the board so each
// screenshot shows the game at its best. No fake images, no drawn mock-ups:
// every pixel comes from the game's own render.

import { aliveUnits, autopilotWardenTurn, canAttack, currentUnit, advanceTurn, createGame, enemyTakeTurn } from './world.js';

// Run whole turns until `steps` player-or-enemy activations have happened.
function playSteps(state, steps) {
  let n = 0;
  while (state.phase === 'play' && n < steps) {
    const u = currentUnit(state);
    if (!u) break;
    if (u.side === 'ward') autopilotWardenTurn(state, u);
    else enemyTakeTurn(state, u);
    n += 1;
    if (state.phase === 'play') advanceTurn(state);
  }
}

// Advance until it is a warden's turn again (or the game ends).
function untilWardenTurn(state) {
  let guard = 0;
  while (state.phase === 'play' && guard < 40) {
    const u = currentUnit(state);
    if (u && u.side === 'ward') return u;
    if (!u) return null;
    enemyTakeTurn(state, u);
    advanceTurn(state);
    guard += 1;
  }
  return currentUnit(state);
}

// Stage one named shot. Returns { state, ui } for the renderer.
export function stageShot(name, seed) {
  const ui = {
    selected: null, hoverTile: null, cursor: null,
    aimMode: null, hoverMission: -1, missionRects: [], endRects: [],
  };
  if (name === 'title') {
    return { screen: 'title', state: null, ui };
  }
  const state = createGame(0, seed);
  if (name === 'battle') {
    // Play forward until a warden's turn where an enemy is in attack range,
    // so the shot shows a live damage preview, not just a walk.
    playSteps(state, 5);
    let u = untilWardenTurn(state);
    let guard = 0;
    while (state.phase === 'play' && guard < 40) {
      u = currentUnit(state);
      if (u && u.side === 'ward') {
        const inRange = aliveUnits(state, 'horde').filter(
          (f) => canAttack(state, u, f.x, f.y),
        );
        if (inRange.length > 0) break;
      }
      if (!u) break;
      if (u.side === 'ward') autopilotWardenTurn(state, u);
      else enemyTakeTurn(state, u);
      if (state.phase === 'play') advanceTurn(state);
      guard += 1;
    }
    u = currentUnit(state);
    if (u && u.side === 'ward') {
      ui.selected = u;
      // Hover the nearest enemy in range so the damage preview shows.
      const foes = aliveUnits(state, 'horde');
      const inRange = foes.filter((f) => canAttack(state, u, f.x, f.y));
      const target = inRange[0] || foes[0];
      if (target) ui.hoverTile = { x: target.x, y: target.y };
      ui.cursor = ui.hoverTile;
    }
    return { screen: 'play', state, ui };
  }
  if (name === 'ability') {
    // Play until the Embermage's turn with enemies clustered near her.
    let guard = 0;
    let mage = null;
    while (state.phase === 'play' && guard < 60) {
      const u = currentUnit(state);
      if (!u) break;
      if (u.side === 'ward' && u.cls === 'embermage' && u.fireballUses > 0) {
        const foes = aliveUnits(state, 'horde').filter(
          (f) => Math.abs(f.x - u.x) + Math.abs(f.y - u.y) <= u.range,
        );
        if (foes.length >= 1) { mage = u; break; }
      }
      if (u.side === 'ward') autopilotWardenTurn(state, u);
      else enemyTakeTurn(state, u);
      if (state.phase === 'play') advanceTurn(state);
      guard += 1;
    }
    if (mage) {
      ui.selected = mage;
      ui.aimMode = 'fireball';
      const foes = aliveUnits(state, 'horde').filter(
        (f) => Math.abs(f.x - mage.x) + Math.abs(f.y - mage.y) <= mage.range,
      );
      if (foes.length > 0) {
        ui.hoverTile = { x: foes[0].x, y: foes[0].y };
        ui.cursor = ui.hoverTile;
      }
    } else {
      // Fallback: show the battle mid-fight instead of an empty stage.
      return stageShot('battle', seed);
    }
    return { screen: 'play', state, ui };
  }
  if (name === 'victory') {
    // Play the whole mission with the autopilot; on a loss, replay with a
    // kinder seed so the victory screen is a real win, not a mock-up.
    let s = state;
    let seedTry = seed;
    while (s.phase !== 'victory' && seedTry < seed + 20) {
      s = createGame(0, seedTry);
      let n = 0;
      while (s.phase === 'play' && n < 400) {
        const u = currentUnit(s);
        if (!u) break;
        if (u.side === 'ward') autopilotWardenTurn(s, u);
        else enemyTakeTurn(s, u);
        n += 1;
        if (s.phase === 'play') advanceTurn(s);
      }
      seedTry += 1;
    }
    return { screen: 'play', state: s, ui };
  }
  return { screen: 'title', state: null, ui };
}
