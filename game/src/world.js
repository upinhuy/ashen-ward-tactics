// Ashen Ward Tactics — world.js
// One job: the game state and its rules — grid, movement, combat, abilities,
// terrain, turn order, enemy AI and the deterministic autopilot used for
// screenshots. Pure logic: no DOM, no canvas, no network.

import { CLASSES, GRID_H, GRID_W, HORDE_NAMES, MISSIONS, TERRAIN, WARDEN_NAMES } from './config.js';
import { mulberry32, roll100 } from './random.js';

let unitCounter = 0;

function parseMap(rows) {
  return rows.map((row) =>
    [...row].map((ch) => (ch === 'F' ? TERRAIN.FOREST : ch === '#' ? TERRAIN.ROCK : ch === 'S' ? TERRAIN.SCORCHED : TERRAIN.PLAIN)),
  );
}

function makeUnit(side, cls, x, y, name) {
  const c = CLASSES[cls];
  return {
    id: `u${++unitCounter}`,
    side, cls, name,
    x, y,
    hp: c.hp, maxHp: c.hp,
    atk: c.atk, def: c.def,
    move: c.move, range: c.range, hit: c.hit, init: c.init,
    alive: true,
    moved: false, acted: false,
    guard: false, aimed: false,
    fireballUses: 2,
  };
}

export function createGame(missionIndex, seed) {
  unitCounter = 0;
  const mission = MISSIONS[missionIndex];
  const rng = mulberry32(seed);
  const state = {
    missionIndex,
    mission,
    seed,
    rng,
    terrain: parseMap(mission.map),
    units: [],
    round: 1,
    order: [],
    orderIndex: 0,
    phase: 'play', // play | victory | defeat
    log: [],
    turnCount: 0,
  };
  mission.wardens.forEach((w, i) => {
    state.units.push(makeUnit('ward', w.cls, w.x, w.y, `${WARDEN_NAMES[i]} the ${CLASSES[w.cls].name}`));
  });
  mission.horde.forEach((h, i) => {
    state.units.push(makeUnit('horde', h.cls, h.x, h.y, `${HORDE_NAMES[i % HORDE_NAMES.length]} the ${CLASSES[h.cls].name}`));
  });
  state.order = computeOrder(state);
  state.log.push(`${mission.name} — defeat the Cinder Horde!`);
  state.log.push('Click a Warden, then a blue tile to move, a red tile to attack.');
  beginTurn(state);
  return state;
}

export function aliveUnits(state, side) {
  return state.units.filter((u) => u.alive && (!side || u.side === side));
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function terrainAt(state, x, y) {
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return TERRAIN.ROCK;
  return state.terrain[y][x];
}

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

// Turn order: initiative, highest first; ties broken by side (wardens first).
export function computeOrder(state) {
  return aliveUnits(state)
    .slice()
    .sort((a, b) => b.init - a.init || (a.side === 'ward' ? -1 : 1) || a.id.localeCompare(b.id));
}

export function currentUnit(state) {
  return state.order[state.orderIndex] || null;
}

// Start the current unit's activation: reset flags, apply scorched ground.
export function beginTurn(state) {
  const u = currentUnit(state);
  if (!u) return;
  u.moved = false;
  u.acted = false;
  u.guard = false;
  u.aimed = false;
  if (terrainAt(state, u.x, u.y) === TERRAIN.SCORCHED) {
    damageUnit(state, u, 1, null, 'scorched ground');
    if (!u.alive) {
      state.log.push(`${u.name} fell to the scorched ground.`);
      checkEnd(state);
      if (state.phase !== 'play') return;
    }
  }
  state.turnCount += 1;
}

// Advance to the next unit in the order; start a new round when it wraps.
export function advanceTurn(state) {
  if (state.phase !== 'play') return;
  state.orderIndex += 1;
  if (state.orderIndex >= state.order.length) {
    state.order = computeOrder(state);
    state.orderIndex = 0;
    state.round += 1;
    state.log.push(`— Round ${state.round} —`);
  }
  // Skip dead units (they stay in the order list until the round rebuilds).
  let guard = 0;
  while (state.orderIndex < state.order.length && !state.order[state.orderIndex].alive && guard < 64) {
    state.orderIndex += 1;
    guard += 1;
  }
  if (state.orderIndex >= state.order.length) {
    state.order = computeOrder(state);
    state.orderIndex = 0;
    state.round += 1;
  }
  beginTurn(state);
}

export function checkEnd(state) {
  if (aliveUnits(state, 'horde').length === 0) state.phase = 'victory';
  else if (aliveUnits(state, 'ward').length === 0) state.phase = 'defeat';
}

// Breadth-first reachable tiles for a unit, avoiding rock and occupied tiles.
export function reachableTiles(state, unit) {
  const seen = new Map();
  const key = (x, y) => `${x},${y}`;
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  seen.set(key(unit.x, unit.y), 0);
  const out = [];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.cost > 0) out.push({ x: cur.x, y: cur.y, cost: cur.cost });
    if (cur.cost >= unit.move) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      if (terrainAt(state, nx, ny) === TERRAIN.ROCK) continue;
      if (unitAt(state, nx, ny)) continue;
      if (seen.has(key(nx, ny))) continue;
      seen.set(key(nx, ny), cur.cost + 1);
      queue.push({ x: nx, y: ny, cost: cur.cost + 1 });
    }
  }
  return out;
}

// Straight-line check: no rock between attacker and target (Bresenham).
export function hasLineOfSight(state, ax, ay, bx, by) {
  let x = ax;
  let y = ay;
  const dx = Math.abs(bx - ax);
  const dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx - dy;
  while (!(x === bx && y === by)) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === bx && y === by) break;
    if (terrainAt(state, x, y) === TERRAIN.ROCK) return false;
  }
  return true;
}

export function canAttack(state, attacker, tx, ty) {
  const target = unitAt(state, tx, ty);
  if (!target || target.side === attacker.side) return false;
  if (manhattan(attacker.x, attacker.y, tx, ty) > attacker.range) return false;
  return hasLineOfSight(state, attacker.x, attacker.y, tx, ty);
}

export function attackableTiles(state, unit) {
  const out = [];
  for (const t of aliveUnits(state, unit.side === 'ward' ? 'horde' : 'ward')) {
    if (canAttack(state, unit, t.x, t.y)) out.push({ x: t.x, y: t.y });
  }
  return out;
}

export function effectiveDef(state, target) {
  let d = target.def + (target.guard ? 2 : 0);
  if (terrainAt(state, target.x, target.y) === TERRAIN.FOREST) d += 1;
  return d;
}

export function hitChance(state, attacker, target) {
  let h = attacker.hit + (attacker.aimed ? 20 : 0);
  if (terrainAt(state, target.x, target.y) === TERRAIN.FOREST) h -= 10;
  return Math.max(5, Math.min(95, h));
}

export function damagePreview(state, attacker, target) {
  const dmg = Math.max(1, attacker.atk + (attacker.aimed ? 4 : 0) - effectiveDef(state, target));
  return { dmg, hit: hitChance(state, attacker, target) };
}

export function damageUnit(state, target, amount, source, cause) {
  target.hp -= amount;
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
  }
  return target.alive;
}

// Resolve one attack. Returns { hit, roll, dmg } and logs the outcome,
// including why a shot missed.
export function attack(state, attacker, tx, ty) {
  const target = unitAt(state, tx, ty);
  if (!target) return null;
  const { dmg, hit } = damagePreview(state, attacker, target);
  const roll = roll100(state.rng);
  const result = { hit: roll <= hit, roll, dmg: 0, target };
  if (result.hit) {
    result.dmg = dmg;
    damageUnit(state, target, dmg, attacker, 'attack');
    state.log.push(
      `${attacker.name} hits ${target.name} for ${dmg} DMG (HIT ${hit}%, roll ${roll}).`,
    );
    if (!target.alive) state.log.push(`${target.name} is defeated!`);
  } else {
    state.log.push(
      `${attacker.name} MISSES ${target.name} — chance ${hit}%, rolled ${roll}.`,
    );
  }
  attacker.acted = true;
  attacker.aimed = false;
  checkEnd(state);
  return result;
}

// Fireball: a 3x3 blast centred on a tile in range 3. One roll per target.
export function fireball(state, mage, cx, cy) {
  if (mage.fireballUses <= 0) return null;
  if (manhattan(mage.x, mage.y, cx, cy) > mage.range) return null;
  mage.fireballUses -= 1;
  mage.acted = true;
  const results = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const t = unitAt(state, cx + dx, cy + dy);
      if (!t || t.side === mage.side) continue;
      const hit = Math.max(5, Math.min(95, mage.hit - 5));
      const roll = roll100(state.rng);
      const dmg = Math.max(1, mage.atk - effectiveDef(state, t));
      if (roll <= hit) {
        damageUnit(state, t, dmg, mage, 'fireball');
        state.log.push(`Fireball hits ${t.name} for ${dmg} DMG (roll ${roll}/${hit}%).`);
        if (!t.alive) state.log.push(`${t.name} is defeated!`);
        results.push({ target: t, hit: true, roll, dmg });
      } else {
        state.log.push(`Fireball misses ${t.name} — chance ${hit}%, rolled ${roll}.`);
        results.push({ target: t, hit: false, roll, dmg: 0 });
      }
    }
  }
  if (results.length === 0) state.log.push('Fireball bursts on empty ground.');
  checkEnd(state);
  return results;
}

export function mend(state, cleric, ally) {
  if (!ally || ally.side !== 'ward' || !ally.alive) return false;
  if (manhattan(cleric.x, cleric.y, ally.x, ally.y) > 3) return false;
  const healed = Math.min(8, ally.maxHp - ally.hp);
  ally.hp += healed;
  cleric.acted = true;
  state.log.push(`${cleric.name} mends ${ally.name} for +${healed} HP.`);
  return true;
}

export function guard(state, unit) {
  unit.guard = true;
  unit.acted = true;
  state.log.push(`${unit.name} raises Bulwark (+2 DEF).`);
}

export function aimedShot(state, unit) {
  unit.aimed = true;
  state.log.push(`${unit.name} takes aim (+20 HIT, +4 DMG on the next shot).`);
}

export function moveUnit(state, unit, tx, ty) {
  const tiles = reachableTiles(state, unit);
  if (!tiles.some((t) => t.x === tx && t.y === ty)) return false;
  unit.x = tx;
  unit.y = ty;
  unit.moved = true;
  return true;
}

// ---- Enemy AI ------------------------------------------------------------
// Move toward the nearest warden, then attack the weakest in range.

export function enemyTakeTurn(state, unit) {
  if (!unit.alive || state.phase !== 'play') return;
  const foes = aliveUnits(state, 'ward');
  if (foes.length === 0) return;
  // Attack now if anyone is in range: pick the lowest-HP target.
  let target = bestTargetInRange(state, unit, foes);
  if (!target) {
    // Step toward the nearest foe.
    const nearest = foes.slice().sort(
      (a, b) => manhattan(unit.x, unit.y, a.x, a.y) - manhattan(unit.x, unit.y, b.x, b.y),
    )[0];
    const tiles = reachableTiles(state, unit);
    if (tiles.length > 0) {
      tiles.sort(
        (a, b) =>
          manhattan(a.x, a.y, nearest.x, nearest.y) - manhattan(b.x, b.y, nearest.x, nearest.y),
      );
      const step = tiles[0];
      unit.x = step.x;
      unit.y = step.y;
      unit.moved = true;
    }
    target = bestTargetInRange(state, unit, foes);
  }
  if (target) attack(state, unit, target.x, target.y);
}

function bestTargetInRange(state, unit, foes) {
  const inRange = foes.filter((f) => canAttack(state, unit, f.x, f.y));
  if (inRange.length === 0) return null;
  return inRange.slice().sort((a, b) => a.hp - b.hp)[0];
}

// ---- Deterministic autopilot ----------------------------------------------
// Plays a warden's turn with a simple policy, using the real rules. Used to
// stage screenshots and to prove a mission is winnable.

export function autopilotWardenTurn(state, unit) {
  if (!unit.alive || state.phase !== 'play') return;
  const foes = aliveUnits(state, 'horde');
  if (foes.length === 0) return;
  let target = bestTargetInRange(state, unit, foes);
  if (!target) {
    const nearest = foes.slice().sort(
      (a, b) => manhattan(unit.x, unit.y, a.x, a.y) - manhattan(unit.x, unit.y, b.x, b.y),
    )[0];
    const tiles = reachableTiles(state, unit);
    if (tiles.length > 0) {
      tiles.sort(
        (a, b) =>
          manhattan(a.x, a.y, nearest.x, nearest.y) - manhattan(b.x, b.y, nearest.x, nearest.y),
      );
      moveUnit(state, unit, tiles[0].x, tiles[0].y);
    }
    target = bestTargetInRange(state, unit, foes);
  }
  if (target) {
    if (unit.cls === 'embermage' && unit.fireballUses > 0 && foes.length >= 2) {
      const cluster = findFireballTarget(state, unit, foes);
      if (cluster) fireball(state, unit, cluster.x, cluster.y);
      else attack(state, unit, target.x, target.y);
    } else if (unit.cls === 'cleric') {
      const hurt = aliveUnits(state, 'ward').filter(
        (a) => a.hp < a.maxHp && manhattan(unit.x, unit.y, a.x, a.y) <= 3 && a !== unit,
      );
      if (hurt.length > 0) mend(state, unit, hurt.sort((a, b) => a.hp - b.hp)[0]);
      else attack(state, unit, target.x, target.y);
    } else {
      attack(state, unit, target.x, target.y);
    }
  }
}

function findFireballTarget(state, unit, foes) {
  let best = null;
  let bestCount = 0;
  for (const f of foes) {
    if (manhattan(unit.x, unit.y, f.x, f.y) > unit.range) continue;
    let count = 0;
    for (const g of foes) {
      if (Math.abs(g.x - f.x) <= 1 && Math.abs(g.y - f.y) <= 1) count += 1;
    }
    if (count > bestCount) { bestCount = count; best = f; }
  }
  return bestCount >= 2 ? best : null;
}

// Play whole turns automatically until the mission ends or the step cap hits.
// Returns 'victory' | 'defeat' | 'ongoing'.
export function autoplayToEnd(state, maxSteps = 400) {
  let steps = 0;
  while (state.phase === 'play' && steps < maxSteps) {
    const u = currentUnit(state);
    if (!u) break;
    if (u.side === 'ward') autopilotWardenTurn(state, u);
    else enemyTakeTurn(state, u);
    steps += 1;
    if (state.phase === 'play') advanceTurn(state);
  }
  return state.phase === 'play' ? 'ongoing' : state.phase;
}
