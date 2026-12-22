'use strict';
// Règles déterministes utilisées par la résolution et les aperçus.
const GameRules = (() => {
  function seeded(str) {
    let a = 0;
    for (const c of str) a = Math.imul(a ^ c.charCodeAt(0), 2654435761) >>> 0;
    const next = () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.state = () => a;
    next.restore = state => { a = state >>> 0; };
    return next;
  }
  function damage(source, target, base) {
    let value = base + (source.st.str || 0);
    if (source.st.weak) value *= 0.75;
    if (target.st.vuln) value *= 1.5;
    return Math.max(0, Math.floor(value));
  }
  return { seeded, damage };
})();
