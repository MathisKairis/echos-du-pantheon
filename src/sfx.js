'use strict';
/*
 * Sons du jeu, synthétisés avec WebAudio (aucun fichier). SFX.play(name) ; SFX.muted coupe tout.
 * Le contexte audio n'est créé qu'au premier geste du joueur (règle des navigateurs).
 * Aucune erreur si l'audio est indisponible : le jeu continue en silence.
 */
const SFX = (() => {
  let ctx = null;
  // [forme d'onde, fréquence de départ, fréquence de fin, durée (s), volume, décalage (s)]
  const SOUNDS = {
    card:   [['triangle', 520, 820, .08, .10]],
    hit:    [['square', 170, 50, .13, .14], ['sawtooth', 90, 40, .1, .08]],
    block:  [['triangle', 330, 300, .09, .12], ['sine', 660, 640, .06, .06, .03]],
    heal:   [['sine', 440, 880, .25, .10]],
    poison: [['sawtooth', 240, 110, .2, .06]],
    coin:   [['square', 988, 988, .06, .07], ['square', 1319, 1319, .14, .07, .06]],
    page:   [['triangle', 1300, 700, .06, .05]],
    boss:   [['sine', 110, 82, .55, .12], ['triangle', 220, 165, .5, .08, .08], ['sine', 330, 247, .4, .06, .18]],
    act:    [['triangle', 392, 523, .18, .08], ['triangle', 659, 784, .25, .08, .12]],
    win:    [523, 659, 784, 1047].map((f, i) => ['triangle', f, f, .14, .10, i * .1]),
    lose:   [['sawtooth', 392, 160, .6, .08], ['sine', 196, 98, .7, .10, .1]],
    click:  [['square', 720, 640, .03, .04]],
    combo:  [['triangle', 440, 445, .12, .08], ['sine', 880, 890, .10, .04, .03]],
    kill:   [['sine', 150, 38, .38, .2], ['triangle', 660, 1320, .22, .06, .05]],
    rare:   [659, 880, 1109, 1319].map((f, i) => ['sine', f, f, .3, .06, i * .07]),
  };
  const unlock = () => {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (ctx.state === 'running') { removeEventListener('pointerdown', unlock, true); removeEventListener('keydown', unlock, true); }
    } catch { ctx = null; }
  };
  addEventListener('pointerdown', unlock, true);
  addEventListener('keydown', unlock, true);

  function tone([type, f0, f1, dur, vol, delay = 0], pitch) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(f1 * pitch, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + .02);
  }
  const last = {};
  return {
    muted: false,
    // pitch : multiplicateur de hauteur (1 = note d'origine)
    play(name, pitch = 1) {
      if (this.muted || !ctx || !SOUNDS[name]) return;
      const now = Date.now();
      if (now - (last[name] || 0) < 40) return; // coups multiples : pas de mur de son
      last[name] = now;
      try { SOUNDS[name].forEach(s => tone(s, pitch)); } catch { /* audio indisponible */ }
    },
  };
})();
