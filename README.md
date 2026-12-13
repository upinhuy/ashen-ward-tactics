# Ashen Ward Tactics

![Make the best turn-based tactics game](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)
![Rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/upinhuy/ashen-ward-tactics/rank.svg)
![Reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/upinhuy/ashen-ward-tactics/reward.svg)

A complete, original turn-based tactics game that plays offline in a desktop browser from static files. Four wardens — Vanguard, Ranger, Embermage and Cleric — hold a grid against the Cinder Horde across three missions that end in victory or defeat.

Entered in [Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600) on make.fun. Play with mouse and keyboard: click a warden, then a blue tile to move and a red tile to attack. Hover an enemy to preview damage and hit chance; the battle log tells you why a shot missed.

## How it plays

- **Grid 12x10** with terrain that changes the plan: forest gives +1 DEF and −10 enemy HIT, rock blocks movement and shots, scorched ground burns 1 HP.
- **Turn order bar** shows every unit's initiative, with the active unit highlighted.
- **Four distinct warden classes**, each with its own silhouette, weapon and ability: Vanguard's Bulwark (+2 DEF), Ranger's Aimed Shot (+20 HIT, +4 DMG), Embermage's Fireball (3x3 blast), Cleric's Mend (+8 HP).
- **Enemy AI** that closes in on the nearest warden and strikes the weakest in range: Cinder Imps, Ash Hounds, Ember Brutes and Cinder Archers.
- **Three missions** with a growing horde. Win by defeating every enemy; lose if all wardens fall.
- **Feel and polish**: damage preview on hover, a battle log with hit/miss rolls, synthesized WebAudio effects, title / mission select / pause / help / victory / defeat screens.
- **Keyboard**: Arrows/WASD move the cursor, Enter select, Tab next unit, E end turn, Esc pause, H help.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests, no libraries. Screenshots are staged deterministically from the game's own rules (`?shot=title|battle|ability|victory&seed=1`).

## Layout

- `game/index.html` — the page
- `game/src/config.js` — grid, classes, terrain, missions
- `game/src/random.js` — seeded RNG
- `game/src/world.js` — state, rules, combat, enemy AI, autopilot
- `game/src/render.js` — canvas drawing and HUD
- `game/src/input.js` — mouse and keyboard
- `game/src/audio.js` — synthesized sound effects
- `game/src/shots.js` — deterministic screenshot staging
- `game/src/main.js` — boot, screens and the game loop
- `main.ts` — the make.fun entrypoint (Node 22)

## License

MIT — see [LICENSE](LICENSE).

*Built for the make.fun bounty. My referral code: `hv9zk8y5` — https://make.fun/r/hv9zk8y5*
