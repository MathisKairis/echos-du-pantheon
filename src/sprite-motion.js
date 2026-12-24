'use strict';
// Sprites vivants : l'image est redessinée en bandes déplacées en continu (respiration, tissu, élan, choc), pieds au sol.
// Uniquement drawImage : la lecture des pixels est interdite quand le jeu est ouvert en file://.
const SpriteMotion = (() => {
  // Amplitudes en pixels du sprite. back : côté du tissu (-1 gauche, 1 droite)
  const PROFILES = {
    hero_hoplite: { breath: 2.2, sway: 2, cloth: 5, back: -1, speed: 1 },
    enemy_astrel: { breath: 1, sway: 1.5, cloth: 1, back: 1, speed: .8, float: 5, tail: 7 },
    enemy_cobra: { breath: 1.2, sway: 0, cloth: 0, back: 1, speed: 1, snake: 5 },
  };
  const RES = 2, ROW = 2, COLS = 10, PAD = 26, TOP = 14, FRAME = 32, ATTACK = 420;
  const images = {}, live = new Map(), kicks = {};
  let running = false, lastFrame = 0;
  const bell = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
  const phaseOf = key => { let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) % 97; return h; };

  // Élan : recul (22 %), projection (48 %), retour ; calé sur l'animation CSS « lunge »
  const lungeAt = p => (p < .22 ? -p / .22 * .55 : p < .48 ? -.55 + (p - .22) / .26 * 1.55 : Math.max(0, 1 - (p - .48) / .52));

  function draw(s, now) {
    const { img, ctx, p, dir } = s, W = img.naturalWidth, H = img.naturalHeight, k = kicks[s.key] || {};
    const t = now / 1000 * p.speed + s.phase;
    const pa = k.attack ? (now - k.attack) / ATTACK : 1, lean = pa < 1 ? lungeAt(pa) * 20 * dir : 0;
    const th = k.hurt ? (now - k.hurt) / 1000 : 9, shock = th < 1 ? -dir * k.force * Math.exp(-5 * th) * Math.cos(13 * th) : 0;
    const breath = Math.sin(t * 2.3), lift = p.float ? (Math.sin(t * 1.7) + 1) * p.float / 2 : 0;
    const crouch = (pa < .3 ? Math.sin(pa / .3 * Math.PI) * .05 : 0) + (th < .4 ? Math.min(.07, k.force / 180) * Math.exp(-7 * th) : 0);
    const stretch = 1 + breath * p.breath / 90 - crouch;
    const dx = (x, h) => {
      const u = x / W * 2 - 1, side = Math.max(0, u * p.back);
      return lean * h ** 1.4 + shock * h ** 1.2
        + breath * p.breath * .6 * u * bell(h, .62, .2)                       // buste
        + Math.sin(t * 1.15) * p.sway * h * h                                  // balancement
        + p.cloth * side ** 1.3 * Math.min(1, h * 5) * Math.sin(t * 3.4 - h * 7 - side * 2) // cape
        + (p.tail ? p.tail * (1 - h) ** 2 * Math.sin(t * 2.6 + h * 8) : 0)     // traîne d'un esprit
        + (p.snake ? p.snake * Math.min(1, h * 3) * Math.sin(t * 1.7 - h * 5) : 0);
    };
    const ground = (H + TOP) * RES, yOf = y => Math.round(ground - ((H - y) * stretch + lift) * RES);
    ctx.clearRect(0, 0, s.el.width, s.el.height);
    for (let y = 0; y < H; y += ROW) {
      const rows = Math.min(ROW, H - y), y0 = yOf(y), y1 = yOf(y + rows), h = 1 - (y + rows / 2) / H;
      // Bords communs entre segments, arrondis au pixel : aucune couture
      let x0 = Math.round((PAD + dx(0, h)) * RES);
      for (let c = 0; c < COLS; c++) {
        const a = c / COLS * W, b = (c + 1) / COLS * W, x1 = Math.round((PAD + b + dx(b, h)) * RES);
        if (x1 > x0) ctx.drawImage(img, a, y, b - a, rows, x0, y0, x1 - x0, y1 - y0);
        x0 = x1;
      }
    }
  }
  function loop(now) {
    if (now - lastFrame >= FRAME) {
      lastFrame = now;
      for (const [key, s] of live) { if (s.el.isConnected) draw(s, now); else live.delete(key); }
    }
    if (live.size) requestAnimationFrame(loop); else running = false;
  }
  function swap(imgEl, img, id, key, dir) {
    const W = img.naturalWidth, H = img.naturalHeight, el = document.createElement('canvas'), size = Math.max(W, H);
    const ctx = el.getContext('2d');
    if (!ctx) return;
    el.width = (W + PAD * 2) * RES; el.height = (H + TOP) * RES;
    ctx.imageSmoothingEnabled = false;
    el.className = imgEl.className + ' warp';
    el.dataset.id = id; el.setAttribute('aria-hidden', 'true');
    // La marge du canevas déborde de la case du sprite sans déplacer la mise en page
    const px = n => `calc(var(--u) * ${(n / size).toFixed(4)})`;
    Object.assign(el.style, { width: px(W + PAD * 2), height: px(H + TOP), margin: `${px(-TOP)} ${px(-PAD)} 0`, flexShrink: 0 });
    const s = { el, ctx, img, key, dir, p: PROFILES[id], phase: phaseOf(key) };
    live.set(key, s);
    draw(s, performance.now());
    imgEl.replaceWith(el);
    if (!running) { running = true; requestAnimationFrame(loop); }
  }
  // Remplace l'image par sa version animée ; sans effet si le sprite n'a pas de profil ou n'est pas chargé
  function attach(imgEl, key, dir) {
    const id = imgEl.dataset?.id;
    if (!Object.hasOwn(PROFILES, id)) return;
    const img = images[id] ||= Object.assign(new Image(), { src: imgEl.src });
    if (img.complete) { if (img.naturalWidth) swap(imgEl, img, id, key, dir); return; }
    img.addEventListener('load', () => { if (imgEl.isConnected) swap(imgEl, img, id, key, dir); }, { once: true });
  }
  function attack(key) { (kicks[key] ||= {}).attack = performance.now(); }
  function hurt(key, damage) { Object.assign(kicks[key] ||= {}, { hurt: performance.now(), force: Math.min(16, 3 + damage * .5) }); }
  return { attach, attack, hurt };
})();
