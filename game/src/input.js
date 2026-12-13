// Ashen Ward Tactics — input.js
// One job: turn mouse and keyboard events into game actions. It reads the
// board through world.js and asks the app (main.js) to carry out the action
// — selecting, moving, attacking, using abilities and switching screens.

import { GRID_H, GRID_W } from './config.js';
import { attackableTiles, canAttack, currentUnit, fireball, guard, manhattan, mend, moveUnit, reachableTiles, unitAt } from './world.js';
import { panelButtons, pxToTile } from './render.js';
import { sfx } from './audio.js';

export function updateHover(app, px, py) {
  const { screen, state, ui } = app;
  ui.hoverTile = null;
  ui.hoverMission = -1;
  if (screen === 'title') {
    for (const r of ui.missionRects || []) {
      if (px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h) ui.hoverMission = r.index;
    }
    return;
  }
  if (screen !== 'play' || !state) return;
  ui.hoverTile = pxToTile(px, py);
  if (ui.hoverTile) ui.cursor = { ...ui.hoverTile };
}

export function click(app, px, py) {
  const { screen, state, ui } = app;
  if (screen === 'title') {
    for (const r of ui.missionRects || []) {
      if (px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h) {
        app.startMission(r.index);
        return;
      }
    }
    return;
  }
  if (!state) return;
  if (state.phase === 'victory' || state.phase === 'defeat') {
    for (const r of ui.endRects || []) {
      if (px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h) {
        app.endButton(r.label);
        return;
      }
    }
    return;
  }
  if (screen === 'pause' || screen === 'help') return;
  // Panel buttons first.
  for (const b of panelButtons(screen, state, ui)) {
    if (b.enabled && px >= b.x && px < b.x + b.w && py >= b.y && py < b.y + b.h) {
      app.panelButton(b.id);
      return;
    }
  }
  const tile = pxToTile(px, py);
  if (!tile) return;
  activateTile(app, tile);
}

export function activateTile(app, tile) {
  const { state, ui } = app;
  if (!state || state.phase !== 'play') return;
  const cur = currentUnit(state);
  const sel = ui.selected;

  // Ability targeting modes.
  if (ui.aimMode === 'fireball' && sel && sel.cls === 'embermage') {
    if (manhattan(sel.x, sel.y, tile.x, tile.y) <= sel.range && sel.fireballUses > 0) {
      fireball(state, sel, tile.x, tile.y);
      sfx.fireball();
      ui.aimMode = null;
      app.afterPlayerAction();
    } else {
      ui.aimMode = null;
      state.log.push('Fireball cancelled — pick a tile in range 3.');
    }
    return;
  }
  if (ui.aimMode === 'mend' && sel && sel.cls === 'cleric') {
    const ally = unitAt(state, tile.x, tile.y);
    if (ally && ally.side === 'ward' && ally !== sel && manhattan(sel.x, sel.y, tile.x, tile.y) <= 3) {
      if (mend(state, sel, ally)) {
        sfx.heal();
        ui.aimMode = null;
        app.afterPlayerAction();
      }
    } else {
      ui.aimMode = null;
      state.log.push('Mend cancelled — pick a hurt ally in range 3.');
    }
    return;
  }

  const clicked = unitAt(state, tile.x, tile.y);
  // Attack an enemy in range.
  if (clicked && clicked.side === 'horde' && sel && sel === cur && !sel.acted && canAttack(state, sel, tile.x, tile.y)) {
    const result = app.attackTarget(sel, tile.x, tile.y);
    if (result) {
      if (result.hit) sfx.hit();
      else sfx.miss();
      app.afterPlayerAction();
    }
    return;
  }
  // Select one of our wardens.
  if (clicked && clicked.side === 'ward') {
    ui.selected = clicked;
    ui.aimMode = null;
    sfx.select();
    return;
  }
  // Move the selected (current) warden.
  if (sel && sel === cur && !sel.moved) {
    const tiles = reachableTiles(state, sel);
    if (tiles.some((t) => t.x === tile.x && t.y === tile.y)) {
      if (moveUnit(state, sel, tile.x, tile.y)) {
        sfx.move();
        state.log.push(`${sel.name} moves to (${tile.x}, ${tile.y}).`);
      }
      return;
    }
  }
  // Clicked elsewhere: clear the aim mode, keep the selection.
  if (ui.aimMode) ui.aimMode = null;
}

export function key(app, k) {
  const { screen, state, ui } = app;
  const key = k.toLowerCase();

  if (screen === 'title') {
    if (key === 'h') { app.showHelp(); return; }
    if (key >= '1' && key <= '3') { app.startMission(Number(key) - 1); return; }
    return;
  }
  if (screen === 'help') {
    if (key === 'h' || key === 'escape') app.closeHelp();
    return;
  }
  if (screen === 'pause') {
    if (key === 'escape') app.resume();
    else if (key === 'r') app.restartMission();
    else if (key === 't') app.toTitle();
    return;
  }
  if (!state) return;
  if (state.phase === 'victory') {
    if (key === 'n') app.nextMission();
    else if (key === 'r') app.restartMission();
    else if (key === 't') app.toTitle();
    return;
  }
  if (state.phase === 'defeat') {
    if (key === 'r') app.restartMission();
    else if (key === 't') app.toTitle();
    return;
  }

  // Play screen.
  if (key === 'escape') {
    if (ui.aimMode) { ui.aimMode = null; return; }
    app.pause();
    return;
  }
  if (key === 'h') { app.showHelp(); return; }
  if (key === 'tab') {
    app.cycleWarden();
    return;
  }
  if (key === 'e') {
    app.endPlayerTurn();
    return;
  }
  const cur = currentUnit(state);
  const dirs = {
    arrowup: [0, -1], w: [0, -1],
    arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0],
    arrowright: [1, 0], d: [1, 0],
  };
  if (dirs[key]) {
    const [dx, dy] = dirs[key];
    const c = ui.cursor || (cur ? { x: cur.x, y: cur.y } : { x: 0, y: 0 });
    ui.cursor = {
      x: Math.max(0, Math.min(GRID_W - 1, c.x + dx)),
      y: Math.max(0, Math.min(GRID_H - 1, c.y + dy)),
    };
    ui.hoverTile = { ...ui.cursor };
    return;
  }
  if (key === 'enter' || key === ' ') {
    const t = ui.cursor || (cur ? { x: cur.x, y: cur.y } : { x: 0, y: 0 });
    activateTile(app, t);
  }
}

// Panel button actions, shared by mouse and keyboard paths.
export function doPanelButton(app, id) {
  const { state, ui } = app;
  if (!state) return;
  const cur = currentUnit(state);
  if (id === 'pause') { app.pause(); return; }
  if (id === 'help') { app.showHelp(); return; }
  if (!cur || cur.side !== 'ward' || state.phase !== 'play') return;
  if (id === 'wait' || id === 'end') {
    if (id === 'wait') state.log.push(`${cur.name} waits.`);
    app.afterPlayerAction();
    return;
  }
  if (id === 'ability') {
    if (cur.acted) return;
    if (cur.cls === 'vanguard') {
      guard(state, cur);
      sfx.select();
      app.afterPlayerAction();
    } else if (cur.cls === 'ranger') {
      state.log.push(`${cur.name} takes aim (+20 HIT, +4 DMG on the next shot).`);
      cur.aimed = true;
      sfx.select();
    } else if (cur.cls === 'embermage') {
      ui.aimMode = ui.aimMode === 'fireball' ? null : 'fireball';
      sfx.select();
    } else if (cur.cls === 'cleric') {
      ui.aimMode = ui.aimMode === 'mend' ? null : 'mend';
      sfx.select();
    }
  }
}

export { attackableTiles };
