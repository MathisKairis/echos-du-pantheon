'use strict';
// Effets décoratifs indépendants des règles de jeu.
const VisualEffects = (() => {
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function cinema(name, kind = 'boss') {
    if (reduced()) return;
    document.querySelectorAll('.cinema-intro').forEach(el => el.remove());
    const el = document.createElement('div');
    el.className = 'cinema-intro ' + kind;
    el.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = name;
    el.appendChild(label);
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }
  function impact(rect, kind, strength = 1) {
    if (!rect || reduced()) return;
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
  return { cinema, impact, reduced };
})();
