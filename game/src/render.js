// Ashen Ward Tactics — render.js
// One job: draw everything on the canvas — the board, the units, the HUD,
// the turn order, the panels and every screen. No rules live here; it only
// reads state and paints it.

import {
  CLASSES, GRID_H, GRID_W, GRID_X, GRID_Y, LOG_LINES, MISSIONS, PANEL_W, PANEL_X,
  TERRAIN, TERRAIN_NAME, TILE, VIEW_H, VIEW_W,
} from './config.js';
import {
  aliveUnits, attackableTiles, canAttack, currentUnit, damagePreview,
  effectiveDef, hitChance, reachableTiles, terrainAt, unitAt,
} from './world.js';

export function tileToPx(x, y) {
  return { px: GRID_X + x * TILE, py: GRID_Y + y * TILE };
}

export function pxToTile(px, py) {
  const x = Math.floor((px - GRID_X) / TILE);
  const y = Math.floor((py - GRID_Y) / TILE);
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return null;
  return { x, y };
}

// Panel buttons, shared with input.js through this single definition.
export function panelButtons(screen, state, ui) {
  const btns = [];
  if (screen === 'play') {
    const cur = currentUnit(state);
    const isWardTurn = cur && cur.side === 'ward' && state.phase === 'play';
    btns.push({ id: 'ability', label: abilityLabel(cur), x: PANEL_X, y: 556, w: 150, h: 40, enabled: isWardTurn && !!cur && !!CLASSES[cur.cls].ability && !cur.acted });
    btns.push({ id: 'wait', label: 'Wait', x: PANEL_X + 160, y: 556, w: 140, h: 40, enabled: isWardTurn });
    btns.push({ id: 'end', label: 'End Turn', x: PANEL_X + 310, y: 556, w: 158, h: 40, enabled: isWardTurn });
    btns.push({ id: 'pause', label: 'Pause (Esc)', x: PANEL_X, y: 606, w: 224, h: 36, enabled: true });
    btns.push({ id: 'help', label: 'Help (H)', x: PANEL_X + 234, y: 606, w: 234, h: 36, enabled: true });
  }
  return btns;
}

function abilityLabel(unit) {
  if (!unit) return 'Ability';
  const a = CLASSES[unit.cls].ability;
  return a ? a.name : 'Ability';
}

// ---- main draw ------------------------------------------------------------

export function draw(ctx, screen, state, ui, now) {
  drawBackground(ctx);
  if (screen === 'title') {
    drawTitle(ctx, ui);
    return;
  }
  drawTopBar(ctx, state, now);
  drawGrid(ctx, state, ui, now);
  drawUnits(ctx, state, ui, now);
  drawPanel(ctx, screen, state, ui);
  if (screen === 'pause') drawPause(ctx);
  if (screen === 'help') drawHelp(ctx);
  if (state.phase === 'victory') drawEndScreen(ctx, state, true, ui);
  if (state.phase === 'defeat') drawEndScreen(ctx, state, false, ui);
}

function drawBackground(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#1c1712');
  g.addColorStop(1, '#0e0c0a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // faint ember dust
  ctx.fillStyle = 'rgba(240,120,58,0.05)';
  for (let i = 0; i < 24; i++) {
    const x = (i * 173) % VIEW_W;
    const y = (i * 97) % VIEW_H;
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTopBar(ctx, state, now) {
  ctx.fillStyle = '#241d16';
  ctx.fillRect(0, 0, VIEW_W, 96);
  ctx.fillStyle = '#f0783a';
  ctx.fillRect(0, 94, VIEW_W, 2);
  ctx.fillStyle = '#f5e6c8';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ASHEN WARD TACTICS', 36, 30);
  ctx.fillStyle = '#c9a86a';
  ctx.font = '14px Georgia, serif';
  ctx.fillText(`${state.mission.name}  ·  Round ${state.round}  ·  Turn ${state.turnCount}`, 36, 60);
  // Turn order bar.
  ctx.fillStyle = '#c9a86a';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TURN', 540, 40);
  ctx.fillText('ORDER', 540, 58);
  const order = state.order;
  const start = state.orderIndex;
  for (let i = 0; i < Math.min(8, order.length); i++) {
    const u = order[(start + i) % order.length];
    if (!u) break;
    const cx = 660 + i * 72;
    const cy = 46;
    const isCurrent = i === 0;
    ctx.beginPath();
    ctx.arc(cx, cy, isCurrent ? 21 : 17, 0, Math.PI * 2);
    ctx.fillStyle = CLASSES[u.cls].color;
    ctx.fill();
    ctx.lineWidth = isCurrent ? 3 : 1;
    ctx.strokeStyle = isCurrent ? '#ffd76a' : (u.alive ? '#f5e6c8' : '#666');
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${isCurrent ? 10 : 9}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(CLASSES[u.cls].short, cx, cy - 1);
    ctx.fillStyle = isCurrent ? '#ffd76a' : (u.alive ? '#f5e6c8' : '#888');
    ctx.font = isCurrent ? 'bold 10px sans-serif' : '9px sans-serif';
    ctx.fillText(u.name.split(' ')[0], cx, cy + 30);
    if (isCurrent) {
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - 30);
      ctx.lineTo(cx + 6, cy - 30);
      ctx.lineTo(cx, cy - 23);
      ctx.closePath();
      ctx.fill();
      ctx.font = 'bold 8px sans-serif';
      ctx.fillText('ACTIVE', cx, cy + 42);
    }
  }
  ctx.textAlign = 'left';
}

function drawGrid(ctx, state, ui, now) {
  const cur = currentUnit(state);
  const isActiveWarden = ui.selected === cur && cur && cur.side === 'ward' && state.phase === 'play';
  const showMove = isActiveWarden && !ui.selected.moved;
  const showAtk = isActiveWarden && !ui.selected.acted;
  const moveTiles = showMove ? reachableTiles(state, ui.selected) : [];
  const atkTiles = showAtk ? attackableTiles(state, ui.selected) : [];
  const moveSet = new Set(moveTiles.map((t) => `${t.x},${t.y}`));
  const atkSet = new Set(atkTiles.map((t) => `${t.x},${t.y}`));

  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const { px, py } = tileToPx(x, y);
      const t = terrainAt(state, x, y);
      ctx.fillStyle = t === TERRAIN.FOREST ? '#2c4426' : t === TERRAIN.ROCK ? '#3a3a40' : t === TERRAIN.SCORCHED ? '#4a2418' : ((x + y) % 2 === 0 ? '#2e2a24' : '#2a2620');
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      if (t === TERRAIN.FOREST) drawForest(ctx, px, py);
      if (t === TERRAIN.ROCK) drawRock(ctx, px, py);
      if (t === TERRAIN.SCORCHED) drawScorch(ctx, px, py);
      const key = `${x},${y}`;
      if (moveSet.has(key)) {
        ctx.fillStyle = 'rgba(79,142,247,0.35)';
        ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      }
      if (atkSet.has(key)) {
        ctx.fillStyle = 'rgba(220,60,50,0.38)';
        ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = 'rgba(255,90,70,0.9)';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      }
      ctx.strokeStyle = 'rgba(245,230,200,0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
  // Fireball targeting: 3x3 preview around the hovered tile.
  if (ui.aimMode === 'fireball' && ui.hoverTile) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = ui.hoverTile.x + dx;
        const y = ui.hoverTile.y + dy;
        if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) continue;
        const { px, py } = tileToPx(x, y);
        ctx.fillStyle = 'rgba(240,120,58,0.45)';
        ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      }
    }
  }
  // Cursor tile.
  if (ui.hoverTile) {
    const { px, py } = tileToPx(ui.hoverTile.x, ui.hoverTile.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
  }
  // Selected unit ring.
  if (ui.selected) {
    const { px, py } = tileToPx(ui.selected.x, ui.selected.y);
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
  }
  // Legend under the grid.
  ctx.fillStyle = '#c9a86a';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Blue = move   Red = attack range   Gold = selected', GRID_X, GRID_Y + GRID_H * TILE + 14);
}

function drawForest(ctx, px, py) {
  ctx.fillStyle = '#4a7a3a';
  for (const [ox, oy, s] of [[14, 34, 12], [34, 30, 14], [26, 42, 10]]) {
    ctx.beginPath();
    ctx.moveTo(px + ox, py + oy - s);
    ctx.lineTo(px + ox - s * 0.7, py + oy + s * 0.6);
    ctx.lineTo(px + ox + s * 0.7, py + oy + s * 0.6);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRock(ctx, px, py) {
  ctx.fillStyle = '#6a6a72';
  ctx.beginPath();
  ctx.moveTo(px + 12, py + 42);
  ctx.lineTo(px + 22, py + 18);
  ctx.lineTo(px + 38, py + 14);
  ctx.lineTo(px + 48, py + 30);
  ctx.lineTo(px + 42, py + 44);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a8a94';
  ctx.beginPath();
  ctx.moveTo(px + 22, py + 18);
  ctx.lineTo(px + 30, py + 26);
  ctx.lineTo(px + 26, py + 34);
  ctx.closePath();
  ctx.fill();
}

function drawScorch(ctx, px, py) {
  ctx.fillStyle = '#f0783a';
  for (const [ox, oy] of [[14, 16], [34, 26], [44, 44], [20, 42]]) {
    ctx.beginPath();
    ctx.arc(px + ox, py + oy, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(240,120,58,0.5)';
  ctx.beginPath();
  ctx.moveTo(px + 10, py + 50);
  ctx.lineTo(px + 48, py + 10);
  ctx.stroke();
}

// ---- units ----------------------------------------------------------------

function drawUnits(ctx, state, ui, now) {
  for (const u of state.units) {
    if (!u.alive) continue;
    drawUnit(ctx, u, ui, now, state);
  }
}

function drawUnit(ctx, u, ui, now, state) {
  const { px, py } = tileToPx(u.x, u.y);
  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  const c = CLASSES[u.cls];
  const isCurrent = currentUnit(state) === u;
  // Base disc.
  ctx.beginPath();
  ctx.arc(cx, cy + 8, 22, 0, Math.PI * 2);
  ctx.fillStyle = c.dark;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = u.side === 'ward' ? '#f5e6c8' : '#ff9a7a';
  ctx.stroke();
  if (isCurrent) {
    ctx.beginPath();
    ctx.arc(cx, cy + 8, 26 + Math.sin(now / 300) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  drawSilhouette(ctx, u, cx, cy);
  // HP bar.
  const w = 40;
  const ratio = u.hp / u.maxHp;
  ctx.fillStyle = '#111';
  ctx.fillRect(cx - w / 2, py + 4, w, 6);
  ctx.fillStyle = ratio > 0.5 ? '#58c96b' : ratio > 0.25 ? '#e8d44d' : '#c94f4f';
  ctx.fillRect(cx - w / 2 + 1, py + 5, (w - 2) * ratio, 4);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${u.hp}/${u.maxHp}`, cx, py + 13);
  ctx.textAlign = 'left';
}

// Distinct silhouettes per class, drawn in the class colour.
function drawSilhouette(ctx, u, cx, cy) {
  const c = CLASSES[u.cls];
  ctx.fillStyle = c.color;
  ctx.strokeStyle = c.color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  switch (u.cls) {
    case 'vanguard': // broad shield + sword
      ctx.fillRect(cx - 11, cy - 8, 22, 20);
      ctx.beginPath();
      ctx.moveTo(cx + 12, cy - 16);
      ctx.lineTo(cx + 12, cy + 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 6, cy - 12);
      ctx.lineTo(cx + 18, cy - 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy - 14, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'ranger': // slim figure + bow arc
      ctx.fillRect(cx - 5, cy - 6, 10, 18);
      ctx.beginPath();
      ctx.arc(cx - 12, cy - 2, 11, -Math.PI / 2.4, Math.PI / 2.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 13);
      ctx.lineTo(cx - 12, cy + 9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy - 14, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'embermage': // robe triangle + staff with flame
      ctx.beginPath();
      ctx.moveTo(cx, cy - 18);
      ctx.lineTo(cx - 11, cy + 12);
      ctx.lineTo(cx + 11, cy + 12);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + 12, cy - 16);
      ctx.lineTo(cx + 12, cy + 12);
      ctx.stroke();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.arc(cx + 12, cy - 18, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'cleric': // robe + mace with halo
      ctx.beginPath();
      ctx.moveTo(cx, cy - 16);
      ctx.lineTo(cx - 10, cy + 12);
      ctx.lineTo(cx + 10, cy + 12);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + 13, cy - 14);
      ctx.lineTo(cx + 13, cy + 12);
      ctx.stroke();
      ctx.fillStyle = '#fff6c8';
      ctx.beginPath();
      ctx.arc(cx + 13, cy - 16, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy - 16, 8, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'imp': // small horned blob
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 8);
      ctx.lineTo(cx - 14, cy - 18);
      ctx.lineTo(cx - 4, cy - 12);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + 10, cy - 8);
      ctx.lineTo(cx + 14, cy - 18);
      ctx.lineTo(cx + 4, cy - 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.arc(cx - 4, cy - 2, 2, 0, Math.PI * 2);
      ctx.arc(cx + 4, cy - 2, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'hound': // four-legged beast
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 15, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 14, cy - 4, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + 10, cy - 10);
      ctx.lineTo(cx + 12, cy - 18);
      ctx.lineTo(cx + 16, cy - 10);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy + 8);
      ctx.lineTo(cx - 10, cy + 14);
      ctx.moveTo(cx + 8, cy + 8);
      ctx.lineTo(cx + 8, cy + 14);
      ctx.stroke();
      break;
    case 'brute': // big spiked square
      ctx.fillRect(cx - 13, cy - 12, 26, 24);
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 12);
      ctx.lineTo(cx - 6, cy - 20);
      ctx.lineTo(cx - 2, cy - 12);
      ctx.moveTo(cx + 2, cy - 12);
      ctx.lineTo(cx + 6, cy - 20);
      ctx.lineTo(cx + 10, cy - 12);
      ctx.fill();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.arc(cx - 5, cy - 4, 2, 0, Math.PI * 2);
      ctx.arc(cx + 5, cy - 4, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'archer': // slim figure + small bow
      ctx.fillRect(cx - 5, cy - 6, 10, 18);
      ctx.beginPath();
      ctx.arc(cx + 11, cy - 2, 9, -Math.PI / 2.2, Math.PI / 2.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy - 14, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    default:
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
  }
}

// ---- right panel ----------------------------------------------------------

function drawPanel(ctx, screen, state, ui) {
  const x = PANEL_X;
  ctx.fillStyle = '#241d16';
  ctx.fillRect(x, GRID_Y, PANEL_W, GRID_H * TILE);
  ctx.strokeStyle = '#3a2f22';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, GRID_Y + 0.5, PANEL_W - 1, GRID_H * TILE - 1);
  ctx.textBaseline = 'middle';

  const cur = currentUnit(state);
  const sel = ui.selected && ui.selected.alive ? ui.selected : cur;

  // Selected / active unit card.
  ctx.fillStyle = '#c9a86a';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(sel ? 'SELECTED UNIT' : 'NO UNIT', x + 16, GRID_Y + 20);
  if (sel) {
    const c = CLASSES[sel.cls];
    ctx.fillStyle = c.color;
    ctx.fillRect(x + 16, GRID_Y + 34, 10, 54);
    ctx.fillStyle = '#f5e6c8';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.fillText(sel.name, x + 36, GRID_Y + 48);
    ctx.fillStyle = '#c9a86a';
    ctx.font = '13px sans-serif';
    ctx.fillText(`${c.name}  ·  ${c.blurb}`, x + 36, GRID_Y + 72);
    // HP bar.
    ctx.fillStyle = '#111';
    ctx.fillRect(x + 16, GRID_Y + 98, 200, 12);
    ctx.fillStyle = sel.hp / sel.maxHp > 0.5 ? '#58c96b' : '#c94f4f';
    ctx.fillRect(x + 17, GRID_Y + 99, 198 * (sel.hp / sel.maxHp), 10);
    ctx.fillStyle = '#f5e6c8';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`HP ${sel.hp}/${sel.maxHp}`, x + 226, GRID_Y + 104);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#e8dcc0';
    const stats = `ATK ${sel.atk}   DEF ${effectiveDef(state, sel)}   MOVE ${sel.move}   RANGE ${sel.range}   HIT ${sel.hit}%`;
    ctx.fillText(stats, x + 16, GRID_Y + 130);
    const t = terrainAt(state, sel.x, sel.y);
    ctx.fillStyle = '#c9a86a';
    ctx.fillText(`Standing on: ${TERRAIN_NAME[t]}  ·  Tile (${sel.x}, ${sel.y})`, x + 16, GRID_Y + 152);
    if (sel.cls === 'embermage') ctx.fillText(`Fireballs left: ${sel.fireballUses}`, x + 16, GRID_Y + 172);
    if (sel.guard) ctx.fillText('Bulwark active (+2 DEF).', x + 16, GRID_Y + 172);
    if (sel.aimed) ctx.fillText('Aimed: next shot +20 HIT, +4 DMG.', x + 16, GRID_Y + 172);
  }

  // Damage preview.
  const previewY = GRID_Y + 196;
  ctx.fillStyle = '#c9a86a';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('DAMAGE PREVIEW', x + 16, previewY);
  const hover = ui.hoverTile ? unitAt(state, ui.hoverTile.x, ui.hoverTile.y) : null;
  ctx.font = '15px sans-serif';
  if (sel && sel.side === 'ward' && hover && hover.side === 'horde' && canAttack(state, sel, hover.x, hover.y) && !sel.acted) {
    const p = damagePreview(state, sel, hover);
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(`DMG ${p.dmg}  ·  HIT ${p.hit}%  →  ${hover.name}`, x + 16, previewY + 24);
    ctx.fillStyle = '#e8dcc0';
    ctx.font = '13px sans-serif';
    ctx.fillText(`Expected: ${(p.dmg * p.hit / 100).toFixed(1)} dmg. Forest cover: -10 HIT, +1 DEF.`, x + 16, previewY + 46);
  } else if (ui.aimMode === 'fireball') {
    ctx.fillStyle = '#f0783a';
    ctx.fillText('Fireball: click a tile in range 3 — blast hits 3x3.', x + 16, previewY + 24);
    ctx.fillStyle = '#e8dcc0';
    ctx.font = '13px sans-serif';
    ctx.fillText('Each enemy in the blast rolls its own hit chance.', x + 16, previewY + 46);
  } else if (ui.aimMode === 'mend') {
    ctx.fillStyle = '#e8d44d';
    ctx.fillText('Mend: click a hurt ally in range 3 to heal +8 HP.', x + 16, previewY + 24);
  } else {
    ctx.fillStyle = '#8a7a5c';
    ctx.fillText('Hover an enemy in attack range to preview damage.', x + 16, previewY + 24);
    ctx.fillText('Click a blue tile to move, a red tile to attack.', x + 16, previewY + 46);
  }

  // Forces.
  const fy = GRID_Y + 268;
  ctx.fillStyle = '#c9a86a';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('FORCES', x + 16, fy);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#e8dcc0';
  ctx.fillText(`Wardens: ${aliveUnits(state, 'ward').length} standing`, x + 16, fy + 22);
  ctx.fillStyle = '#ff9a7a';
  ctx.fillText(`Cinder Horde: ${aliveUnits(state, 'horde').length} left to defeat`, x + 16, fy + 42);

  // Combat log.
  const ly = GRID_Y + 330;
  ctx.fillStyle = '#c9a86a';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('BATTLE LOG', x + 16, ly);
  ctx.font = '12px monospace, sans-serif';
  const lines = state.log.slice(-LOG_LINES);
  lines.forEach((line, i) => {
    const isMiss = line.includes('MISS') || line.includes('misses');
    ctx.fillStyle = isMiss ? '#ff9a7a' : '#d8cbb0';
    ctx.fillText(truncate(line, 56), x + 16, ly + 20 + i * 18);
  });

  // Buttons.
  for (const b of panelButtons(screen, state, ui)) {
    ctx.fillStyle = b.enabled ? '#3a2f22' : '#221c15';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = b.enabled ? '#c9a86a' : '#4a3f30';
    ctx.lineWidth = 1;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
    ctx.fillStyle = b.enabled ? '#f5e6c8' : '#6a5f4c';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = '#8a7a5c';
  ctx.font = '12px sans-serif';
  ctx.fillText('Arrows/WASD move cursor · Enter select · Tab next unit · Esc pause', x + 16, GRID_Y + GRID_H * TILE - 12);
}

function truncate(s, n) {
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

// ---- screens ---------------------------------------------------------------

function drawTitle(ctx, ui) {
  ctx.fillStyle = '#f5e6c8';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('ASHEN WARD', VIEW_W / 2, 150);
  ctx.fillStyle = '#f0783a';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('TACTICS', VIEW_W / 2, 220);
  ctx.fillStyle = '#c9a86a';
  ctx.font = '18px Georgia, serif';
  ctx.fillText('Four wardens. One cinder horde. A grid where every step matters.', VIEW_W / 2, 268);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#e8dcc0';
  ctx.fillText('Turn-based tactics: move, strike, and break the horde before it breaks you.', VIEW_W / 2, 296);

  ui.missionRects = [];
  MISSIONS.forEach((m, i) => {
    const y = 340 + i * 96;
    const w = 640;
    const x = (VIEW_W - w) / 2;
    ctx.fillStyle = ui.hoverMission === i ? '#3a2f22' : '#241d16';
    ctx.fillRect(x, y, w, 80);
    ctx.strokeStyle = ui.hoverMission === i ? '#ffd76a' : '#c9a86a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, 78);
    ctx.fillStyle = '#f5e6c8';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(m.name, x + 24, y + 32);
    ctx.fillStyle = '#c9a86a';
    ctx.font = '14px sans-serif';
    ctx.fillText(m.desc, x + 24, y + 58);
    ctx.fillStyle = '#f0783a';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${m.horde.length} enemies  ▶`, x + w - 24, y + 40);
    ctx.textAlign = 'center';
    ui.missionRects.push({ x, y, w, h: 80, index: i });
  });
  ctx.fillStyle = '#8a7a5c';
  ctx.font = '13px sans-serif';
  ctx.fillText('Click a mission to begin  ·  Mouse + keyboard  ·  H for help', VIEW_W / 2, 660);
  if (ui.best) {
    ctx.fillStyle = '#58c96b';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`Best victory: ${ui.best}`, VIEW_W / 2, 690);
  }
  ctx.textAlign = 'left';
}

function drawPause(ctx) {
  overlay(ctx);
  ctx.fillStyle = '#f5e6c8';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW_W / 2, 300);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#e8dcc0';
  ctx.fillText('Esc — resume    ·    R — restart mission    ·    T — title screen', VIEW_W / 2, 350);
  ctx.textAlign = 'left';
}

function drawHelp(ctx) {
  overlay(ctx);
  ctx.fillStyle = '#241d16';
  ctx.fillRect(320, 120, 640, 480);
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 2;
  ctx.strokeRect(321, 121, 638, 478);
  ctx.fillStyle = '#f5e6c8';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOW TO PLAY', VIEW_W / 2, 170);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#e8dcc0';
  const lines = [
    'Click a Warden, then a BLUE tile to move.',
    'Click a RED tile (an enemy in range) to attack.',
    'Hover an enemy to preview DMG and HIT chance.',
    'Forest gives +1 DEF and -10 enemy HIT. Rock blocks',
    'movement and shots. Scorched ground burns 1 HP.',
    'Each unit moves once and acts once per turn.',
    'Embermage Fireball hits a 3x3 area. Cleric mends allies.',
    'Vanguard Bulwark adds +2 DEF. Ranger Aimed Shot',
    'adds +20 HIT and +4 DMG.',
    '',
    'Mouse: click to select, move and attack.',
    'Keyboard: Arrows/WASD cursor · Enter select',
    'Tab next unit · E end turn · Esc pause · H help',
    '',
    'Win by defeating every enemy. Lose if all wardens fall.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, VIEW_W / 2, 210 + i * 22));
  ctx.fillStyle = '#c9a86a';
  ctx.fillText('Press H or Esc to close', VIEW_W / 2, 560);
  ctx.textAlign = 'left';
}

function drawEndScreen(ctx, state, won, ui) {
  overlay(ctx);
  ctx.fillStyle = '#241d16';
  ctx.fillRect(340, 180, 600, 360);
  ctx.strokeStyle = won ? '#58c96b' : '#c94f4f';
  ctx.lineWidth = 3;
  ctx.strokeRect(341, 181, 598, 358);
  ctx.fillStyle = won ? '#58c96b' : '#c94f4f';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(won ? 'VICTORY' : 'DEFEAT', VIEW_W / 2, 270);
  ctx.fillStyle = '#f5e6c8';
  ctx.font = '17px Georgia, serif';
  ctx.fillText(
    won ? 'The Cinder Horde is broken. The ward holds.' : 'The wardens have fallen. The ash takes all.',
    VIEW_W / 2, 312,
  );
  ctx.fillStyle = '#e8dcc0';
  ctx.font = '15px sans-serif';
  const standing = aliveUnits(state, 'ward').length;
  ctx.fillText(`Mission: ${state.mission.name}`, VIEW_W / 2, 352);
  ctx.fillText(`Rounds fought: ${state.round}  ·  Wardens standing: ${standing}`, VIEW_W / 2, 380);
  ctx.fillStyle = '#c9a86a';
  ctx.fillText(won ? 'N — next mission    ·    R — play again    ·    T — title' : 'R — try again    ·    T — title', VIEW_W / 2, 430);
  ctx.fillText('Click a button below or press a key.', VIEW_W / 2, 458);
  ui.endRects = [];
  const labels = won ? ['Next Mission', 'Play Again', 'Title'] : ['Try Again', 'Title'];
  labels.forEach((label, i) => {
    const w = 170;
    const gap = 20;
    const total = labels.length * w + (labels.length - 1) * gap;
    const x = (VIEW_W - total) / 2 + i * (w + gap);
    const y = 480;
    ctx.fillStyle = '#3a2f22';
    ctx.fillRect(x, y, w, 40);
    ctx.strokeStyle = '#c9a86a';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 39);
    ctx.fillStyle = '#f5e6c8';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(label, x + w / 2, y + 21);
    ui.endRects.push({ x, y, w, h: 40, label });
  });
  ctx.textAlign = 'left';
}

function overlay(ctx) {
  ctx.fillStyle = 'rgba(10,8,6,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}
