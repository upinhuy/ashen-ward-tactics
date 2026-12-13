// Ashen Ward Tactics — audio.js
// One job: tiny synthesized sound effects with the Web Audio API.
// No audio files, no network. Everything is a short oscillator blip.

let ctx = null;

function audioCtx() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, dur, type, gain, slideTo) {
  const ac = audioCtx();
  if (!ac) return;
  try {
    if (ac.state === 'suspended') void ac.resume();
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(gain || 0.08, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  } catch {
    // Sound is garnish; a silent game is still a game.
  }
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  move() { tone(440, 0.09, 'sine', 0.07, 620); },
  hit() { tone(180, 0.16, 'square', 0.09, 90); },
  miss() { tone(500, 0.18, 'sawtooth', 0.05, 220); },
  heal() { tone(520, 0.2, 'sine', 0.07, 780); },
  fireball() { tone(220, 0.3, 'sawtooth', 0.08, 60); },
  victory() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => tone(f, 0.22, 'triangle', 0.08), i * 130);
    });
  },
  defeat() {
    [392, 330, 262, 196].forEach((f, i) => {
      setTimeout(() => tone(f, 0.25, 'sine', 0.07), i * 150);
    });
  },
};
