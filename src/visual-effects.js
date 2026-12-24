'use strict';
// Effets décoratifs indépendants des règles de jeu.
const VisualEffects = (() => {
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motes = [[12, 31], [20, 54], [28, 19], [34, 43], [41, 12], [48, 36], [55, 22],
    [61, 48], [68, 15], [74, 37], [82, 24], [90, 51], [95, 18]];
  let cameraKick = null;
  // Les calques restent décoratifs et ne capturent aucun geste de jeu.
  function chronosScene(firstFrame) {
    return `<div class="chronos-scene ${firstFrame ? 'scene-enter' : ''}" aria-hidden="true">
      <div class="chronos-camera">
        <div class="chronos-back"></div><div class="chronos-light"></div>
        <div class="chronos-clock"></div><div class="chronos-floor"></div>
      </div>
      <div class="chronos-motes">${motes.map(([x, y], i) =>
        `<i style="--x:${x}%;--y:${y}%;--delay:-${i * .7}s;--duration:${4 + i % 4}s"></i>`).join('')}</div>
      <div class="chronos-frame left"></div><div class="chronos-frame right"></div>
    </div>`;
  }
  function kickCamera(strength) {
    if (reduced()) return;
    const camera = document.querySelector('.boss-chronos:not(.spd-instant) .chronos-camera');
    if (!camera || typeof camera.animate !== 'function') return;
    cameraKick?.cancel();
    const shift = Math.min(5, 2 + strength * .2);
    cameraKick = camera.animate([
      { transform: `translate(${-shift}px, ${shift * .5}px) scale(1.045)` },
      { transform: 'translate(0, 0) scale(1.025)' }
    ], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }
  // Renvoie true si l'annonce est affichée
  function cinema(name, kind = 'boss') {
    if (reduced()) return false;
    document.querySelectorAll('.cinema-intro').forEach(el => el.remove());
    const el = document.createElement('div');
    el.className = 'cinema-intro ' + kind;
    el.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = name;
    el.appendChild(label);
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1500);
    return true;
  }
  // Voile bref sur les bords de l'écran ; un seul à la fois, jamais plein écran (confort visuel)
  function flash(kind, strength = 1) {
    if (reduced()) return;
    document.querySelector('.screen-flash')?.remove();
    const el = document.createElement('div');
    el.className = 'screen-flash ' + kind;
    el.setAttribute('aria-hidden', 'true');
    el.style.setProperty('--strength', strength);
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 450);
  }
  function impact(rect, kind, strength = 1) {
    if (!rect || reduced()) return;
    if (kind === 'hit') kickCamera(strength);
    let layer = document.getElementById('visual-impacts');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'visual-impacts';
      layer.setAttribute('aria-hidden', 'true');
      document.body.appendChild(layer);
    }
    if (layer.childElementCount > 12) return;
    const el = document.createElement('i');
    el.className = 'impact-ring ' + kind;
    el.style.left = rect.left + rect.width / 2 + 'px';
    el.style.top = rect.top + rect.height * .55 + 'px';
    el.style.setProperty('--size', Math.min(115, 40 + strength * 3) + 'px');
    layer.appendChild(el);
    setTimeout(() => el.remove(), 550);
  }
  return { cinema, flash, impact, reduced, chronosScene };
})();
