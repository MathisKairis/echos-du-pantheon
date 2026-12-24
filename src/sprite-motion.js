'use strict';
// Sprites vivants : l'image est redessinée en bandes déplacées en continu (respiration, tissu, élan, choc), pieds au sol.
// Uniquement drawImage : la lecture des pixels est interdite quand le jeu est ouvert en file://.
const SpriteMotion = (() => {
  // Amplitudes en pixels pour un sprite de 128 px (mises à l'échelle ensuite). back : côté du tissu ou de la queue (-1 gauche, 1 droite) ;
  // from / low : distance au centre et hauteur à partir desquelles il bouge ; foot : vide sous les pieds dans l'image (0 à 1)
  const DEFAULT = { breath: 1.8, sway: 1.5, cloth: 0, back: 1, from: 0, low: 0, speed: 1, float: 0, tail: 0, snake: 0, split: 0, wing: 0, fire: 0, foot: 0 };
  const PROFILES = {
    hero_hoplite: { breath: 2.2, sway: 2, cloth: 5, back: -1 },
    hero_moine: { breath: 2.4, sway: 1.8, speed: .8 },
    hero_pretresse: { breath: 1.6, sway: 2, cloth: 1.5, back: -1 },
    hero_samourai: { breath: 1.6, sway: 1.5, cloth: 5, back: -1 },
    hero_berserker: { breath: 2.8, sway: 1.6, cloth: 4, back: -1, speed: .9 },
    // Guerriers et robes
    enemy_archonte: { cloth: 4, breath: 2 }, enemy_asura: { breath: 2.4, sway: 2.2 }, enemy_chronos: { cloth: 4, sway: 1.2, speed: .75 },
    enemy_cyclope: { breath: 3, sway: 2, speed: .7, foot: .02 }, enemy_minotaure: { breath: 3, sway: 1.6, speed: .8 }, enemy_oni: { breath: 3, sway: 1.6, speed: .8, foot: .16 },
    enemy_moire: { cloth: 4.5, sway: 2.5, speed: .85, foot: .08 }, enemy_yama: { cloth: 2.5, sway: 1.2, speed: .65, foot: .04 }, enemy_satyre: { breath: 2, sway: 3.2, speed: 1.4 },
    enemy_chaudron: { breath: 1.5, sway: 1, speed: .8, fire: 4 },
    // Morts-vivants : balancement raide
    enemy_momie: { breath: .6, sway: 4.5, speed: .7 }, enemy_gasha: { breath: .8, sway: 3.5, cloth: 3, speed: .7 }, enemy_preta: { breath: 2.5, sway: 3, cloth: 2, low: .3 },
    // Fauves : flancs et queue
    enemy_ammit: { breath: 2.6, sway: .8, foot: .06 }, enemy_cerbere: { breath: 2, sway: .8, cloth: 5, from: .45, low: .45, speed: 1.2, foot: .14 },
    enemy_chacal: { breath: 2, sway: .8, cloth: 4, from: .5, low: .3, speed: 1.2, foot: .08 }, enemy_lion: { breath: 2.6, sway: .8, cloth: 5, from: .55, low: .5, foot: .16 },
    enemy_sphinx: { breath: 1.6, sway: .6, cloth: 2.5, from: .7, speed: .6 }, enemy_scarabee: { breath: 2, sway: 1, speed: 1.8, foot: .14 },
    // Serpents
    enemy_cobra: { breath: 1.2, sway: 0, snake: 5 }, enemy_apophis: { breath: 1.5, sway: 0, snake: 4.5, speed: .75 },
    enemy_hydre: { breath: 1.2, sway: 0, snake: 5.5, split: 1.8, speed: .9 }, enemy_meduse: { breath: 1.2, sway: 0, snake: 2.5, fire: 2, speed: .9 },
    // Esprits et créatures ailées
    enemy_astrel: { breath: 1, float: 5, tail: 7, speed: .8 }, enemy_ombre: { breath: 1, float: 5, tail: 7, speed: .7 },
    enemy_spectre: { breath: 1, float: 4, cloth: 5, sway: 2.5, speed: .6, foot: .07 },
    enemy_harpie: { breath: 1, float: 6, wing: 7, speed: 1.3 }, enemy_tengu: { breath: 1.5, float: 2, wing: 4, sway: 1.5, foot: .02 },
  };
  const ROWS = 64, COLS = 10, PAD = 26, TOP = 14, FRAME = 30, BUDGET = 4, ATTACK = 420;
  const images = {}, live = new Map(), kicks = {};
  let running = false;
  const bell = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
  const phaseOf = key => { let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) % 97; return h; };

  // Élan : recul (22 %), projection (48 %), retour ; calé sur l'animation CSS « lunge »
  const lungeAt = p => (p < .22 ? -p / .22 * .55 : p < .48 ? -.55 + (p - .22) / .26 * 1.55 : Math.max(0, 1 - (p - .48) / .52));

  function draw(s, now) {
    const { img, ctx, p, dir, unit, res } = s, W = img.naturalWidth, H = img.naturalHeight, k = kicks[s.key] || {};
    const t = now / 1000 * p.speed + s.phase;
    const pa = k.attack ? (now - k.attack) / ATTACK : 1, lean = pa < 1 ? lungeAt(pa) * 20 * dir : 0;
    const th = k.hurt ? (now - k.hurt) / 1000 : 9, shock = th < 1 ? -dir * k.force * Math.exp(-5 * th) * Math.cos(13 * th) : 0;
    const breath = Math.sin(t * 2.3), lift = p.float ? (Math.sin(t * 1.7) + 1) * p.float / 2 : 0;
    const crouch = (pa < .3 ? Math.sin(pa / .3 * Math.PI) * .05 : 0) + (th < .4 ? Math.min(.07, k.force / 180) * Math.exp(-7 * th) : 0);
    const stretch = 1 + breath * p.breath / 90 - crouch;
    const dx = (x, y) => {
      const u = x / W * 2 - 1, h = Math.max(0, (y - p.foot) / (1 - p.foot)), side = Math.max(0, (u * p.back - p.from) / (1 - p.from));
      return unit * (lean * h ** 1.4 + shock * h ** 1.2
        + breath * p.breath * .6 * u * bell(h, .62, .2)                       // buste
        + Math.sin(t * 1.15) * p.sway * h * h                                  // balancement
        + p.cloth * side ** 1.3 * Math.max(0, Math.min(1, (h - p.low) * 5)) * Math.sin(t * 3.4 - h * 7 - side * 2) // cape, queue
        + p.tail * (1 - h) ** 2 * Math.sin(t * 2.6 + h * 8)                    // traîne d'un esprit
        + p.snake * Math.min(1, h * 3) * Math.sin(t * 1.7 - h * 5 + u * p.split)
        - p.wing * u * Math.abs(u) * Math.min(1, h * 2) * (.5 + .5 * Math.sin(t * 3.2)) // ailes qui se replient
        + p.fire * Math.max(0, (h - .7) / .3) * Math.sin(t * 8 - h * 22));
    };
    const row = H / ROWS, pad = PAD * unit, ground = (H + TOP * unit) * res, yOf = y => Math.round(ground - ((H - y) * stretch + lift * unit) * res);
    ctx.clearRect(0, 0, s.el.width, s.el.height);
    for (let r = 0; r < ROWS; r++) {
      const y = r * row, y0 = yOf(y), y1 = yOf(y + row), h = 1 - (r + .5) / ROWS;
      // Bords communs entre morceaux, arrondis au pixel : aucune couture. Les voisins déplacés d'autant sont dessinés d'un seul coup
      let a = 0, move = Math.round(dx(0, h) * res);
      for (let c = 1; c <= COLS; c++) {
        const b = c / COLS * W, next = Math.round(dx(b, h) * res);
        if (next === move && c < COLS) continue;
        const x0 = Math.round((pad + a) * res) + move, x1 = Math.round((pad + b) * res) + next;
        if (x1 > x0) ctx.drawImage(img, a, y, b - a, row, x0, y0, x1 - x0, y1 - y0);
        a = b; move = next;
      }
    }
  }
  // Machine lente : passé BUDGET ms, les autres sprites attendent l'image suivante (le plus ancien d'abord), le jeu reste fluide
  function loop(now) {
    const start = performance.now();
    for (const [key, s] of [...live].sort((a, b) => a[1].last - b[1].last)) {
      if (!s.el.isConnected) { live.delete(key); continue; }
      if (now - s.last < FRAME || performance.now() - start > BUDGET) continue;
      s.last = now;
      draw(s, now);
    }
    if (live.size) requestAnimationFrame(loop); else running = false;
  }
  function swap(imgEl, img, id, key, dir) {
    const W = img.naturalWidth, H = img.naturalHeight, el = document.createElement('canvas'), size = Math.max(W, H);
    const unit = size / 128, res = size > 180 ? 1 : 2, pad = PAD * unit, top = TOP * unit;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    el.width = Math.round((W + pad * 2) * res); el.height = Math.round((H + top) * res);
    ctx.imageSmoothingEnabled = false;
    el.className = imgEl.className + ' warp';
    el.dataset.id = id; el.setAttribute('aria-hidden', 'true');
    // La marge du canevas déborde de la case du sprite sans déplacer la mise en page
    const px = n => `calc(var(--u) * ${(n / size).toFixed(4)})`;
    Object.assign(el.style, { width: px(W + pad * 2), height: px(H + top), margin: `${px(-top)} ${px(-pad)} 0`, flexShrink: 0 });
    const s = { el, ctx, img, key, dir, unit, res, last: 0, p: { ...DEFAULT, ...PROFILES[id] }, phase: phaseOf(key) };
    live.set(key, s);
    draw(s, performance.now());
    imgEl.replaceWith(el);
    if (!running) { running = true; requestAnimationFrame(loop); }
  }
  // Remplace l'image par sa version animée (mouvement par défaut si le sprite n'a pas de profil) ; sans effet si elle manque
  function attach(imgEl, key, dir) {
    const id = imgEl.dataset?.id;
    if (imgEl.tagName !== 'IMG') return;
    const img = images[id] ||= Object.assign(new Image(), { src: imgEl.src });
    if (img.complete) { if (img.naturalWidth) swap(imgEl, img, id, key, dir); return; }
    img.addEventListener('load', () => { if (imgEl.isConnected) swap(imgEl, img, id, key, dir); }, { once: true });
  }
  function attack(key) { (kicks[key] ||= {}).attack = performance.now(); }
  function hurt(key, damage) { Object.assign(kicks[key] ||= {}, { hurt: performance.now(), force: Math.min(16, 3 + damage * .5) }); }
  return { attach, attack, hurt };
})();
