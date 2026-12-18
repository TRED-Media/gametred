// Small synthesized sound kit (Web Audio, no audio files) + a soft background loop. Off switches live in Settings
// and are kept in localStorage. Browsers only allow audio after a user gesture, so the context starts on the first tap.
const PREF = "tred-world-sound";
let ac = null, master = null, musicGain = null, musicTimer = null;
export const soundPrefs = (() => { try { return { sfx: true, music: false, ...JSON.parse(localStorage.getItem(PREF) || "{}") }; } catch { return { sfx: true, music: false }; } })();
const savePrefs = () => { try { localStorage.setItem(PREF, JSON.stringify(soundPrefs)); } catch { /* ignore */ } };

function ctx() {
  if (ac) return ac;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return null;
  ac = new AC(); master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
  return ac;
}
export function unlockAudio() { const c = ctx(); if (c && c.state === "suspended") c.resume(); if (soundPrefs.music) startMusic(); }

function tone(freq, t, dur, { type = "sine", vol = 0.25, slide = 0, out = master } = {}) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
}
const N = (n) => 440 * 2 ** ((n - 69) / 12);   // MIDI note -> Hz
const SFX = {
  click: (t) => tone(880, t, 0.05, { type: "triangle", vol: 0.12 }),
  coin: (t) => { tone(N(83), t, 0.08, { type: "square", vol: 0.08 }); tone(N(88), t + 0.07, 0.22, { type: "square", vol: 0.08 }); },
  buy: (t) => [76, 79, 84].forEach((n, i) => tone(N(n), t + i * 0.06, 0.18, { type: "triangle", vol: 0.18 })),
  ok: (t) => [72, 76].forEach((n, i) => tone(N(n), t + i * 0.08, 0.2, { type: "sine", vol: 0.2 })),
  error: (t) => tone(220, t, 0.22, { type: "sawtooth", vol: 0.08, slide: -80 }),
  notify: (t) => [81, 88].forEach((n, i) => tone(N(n), t + i * 0.1, 0.25, { type: "sine", vol: 0.15 })),
  medal: (t) => [72, 76, 79, 84, 88].forEach((n, i) => tone(N(n), t + i * 0.07, 0.35, { type: "triangle", vol: 0.16 })),
  levelup: (t) => { [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(N(n), t + i * 0.08, 0.4, { type: "square", vol: 0.07 })); tone(N(48), t, 0.9, { type: "triangle", vol: 0.2 }); },
  door: (t) => tone(300, t, 0.18, { type: "sine", vol: 0.12, slide: 200 }),
  splash: (t) => { for (let i = 0; i < 6; i++) tone(500 + Math.random() * 900, t + i * 0.02, 0.12, { type: "triangle", vol: 0.05, slide: -300 }); },
};
export function sfx(name) {
  if (!soundPrefs.sfx || !SFX[name]) return;
  const c = ctx(); if (!c || c.state !== "running") return;
  SFX[name](c.currentTime + 0.01);
}

// Gentle 8-bar loop: pentatonic arpeggio over two chords, quiet enough to sit under work.
const LOOP = [[60, 64, 67, 72], [57, 60, 64, 69], [53, 57, 60, 65], [55, 59, 62, 67]];
function startMusic() {
  const c = ctx(); if (!c || musicTimer) return;
  musicGain = c.createGain(); musicGain.gain.value = 0.05; musicGain.connect(master);
  let bar = 0, next = c.currentTime + 0.1;
  const step = () => {
    while (next < c.currentTime + 0.6) {
      const chord = LOOP[bar % LOOP.length];
      tone(N(chord[0] - 12), next, 1.9, { type: "sine", vol: 0.5, out: musicGain });
      [0, 1, 2, 3, 2, 1, 3, 2].forEach((k, i) => tone(N(chord[k] + 12), next + i * 0.25, 0.3, { type: "triangle", vol: 0.22, out: musicGain }));
      next += 2; bar++;
    }
  };
  step(); musicTimer = setInterval(step, 250);
}
function stopMusic() { clearInterval(musicTimer); musicTimer = null; if (musicGain) { musicGain.disconnect(); musicGain = null; } }
export function setSound(key, on) {
  soundPrefs[key] = !!on; savePrefs();
  if (key === "music") { if (on) { unlockAudio(); startMusic(); } else stopMusic(); }
}
