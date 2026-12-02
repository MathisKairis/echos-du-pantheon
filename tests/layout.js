'use strict';
// Mise en page : pas de chevauchement, pas de défilement horizontal, tout bouton atteignable. node tests/layout.js
// SHOTS_DIR=... pour sauvegarder des captures.
const fs = require('fs'), path = require('path');
const { openGame, watchBook } = require('./helpers');
const VIEWPORTS = [[1920, 1080], [1280, 800], [1024, 640], [390, 844], [844, 390]];
const dir = process.env.SHOTS_DIR;
const fails = [];

// Exécuté dans la page : liste des problèmes de l'écran courant
function audit(combat) {
  const W = innerWidth, H = innerHeight, out = [];
  const q = s => [...document.querySelectorAll(s)];
  const rect = e => e.getBoundingClientRect();
  const name = e => (e.id ? '#' + e.id : e.className.baseVal ?? e.className).toString().split(' ').slice(0, 2).join('.') + ' « ' + e.textContent.replace(/\s+/g, ' ').trim().slice(0, 18) + ' »';
  const visible = e => { const r = rect(e); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const inView = r => r.left >= -1 && r.top >= -1 && r.right <= W + 1 && r.bottom <= H + 1;
  if (document.documentElement.scrollWidth > W) out.push(`scrollWidth ${document.documentElement.scrollWidth} > ${W}`);
  for (const e of q('#app *')) {
    const s = getComputedStyle(e);
    if (/(auto|scroll)/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1) out.push('défilement horizontal dans ' + name(e));
  }
  // Atteignable : après scrollIntoView, visible sans avoir fait défiler un conteneur non défilable (overflow hidden / document)
  for (const e of q('#app button:not(:disabled), .book button, #app .card, #app .mnode.can, #app .char:not(.locked)').filter(visible)) {
    if (combat && e.closest('.hand')) continue; // la main est vérifiée à part
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    let cheat = scrollX || scrollY || document.body.scrollTop || document.body.scrollLeft;
    for (let a = e.parentElement; a; a = a.parentElement) {
      const s = getComputedStyle(a);
      if ((a.scrollTop && !/(auto|scroll)/.test(s.overflowY)) || (a.scrollLeft && !/(auto|scroll)/.test(s.overflowX))) cheat = true;
    }
    if (cheat || !inView(rect(e))) out.push('inatteignable : ' + name(e));
    scrollTo(0, 0); document.body.scrollTop = document.body.scrollLeft = 0;
    for (const a of q('#app, #app *')) if (a.scrollTop || a.scrollLeft) { a.scrollTop = 0; a.scrollLeft = 0; }
  }
  const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  for (const n of q('.mnode')) for (const o of q('.legend, .map-screen h2')) if (hit(rect(n), rect(o))) out.push('nœud de carte sur ' + name(o));
  if (combat) {
    const union = (a, list) => list.reduce((u, r) => ({ left: Math.min(u.left, r.left), top: Math.min(u.top, r.top), right: Math.max(u.right, r.right), bottom: Math.max(u.bottom, r.bottom) }), a);
    const hand = q('.hand')[0];
    const boxes = [['main', union(rect(hand), q('.hand .card').map(rect))], ['joueur', rect(q('.player')[0])], ['hud', rect(q('.hud')[0])],
      ...q('.foe:not(.dead)').map((e, i) => ['ennemi ' + i, rect(e)]), ...q('.bottom .side').map((e, i) => ['côté ' + i, rect(e)])];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (hit(boxes[i][1], boxes[j][1])) out.push(`chevauchement ${boxes[i][0]} / ${boxes[j][0]}`);
    for (const e of q('.hand .card, .bar, .intent, #btn-end, .energy, #btn-deck, #btn-book, .pile')) if (!inView(rect(e))) out.push('hors écran : ' + name(e));
    // Carte cliquable : son coin visible (non recouvert par la voisine) doit bien lui appartenir
    for (const c of q('.hand .card')) { const r = rect(c); const t = document.elementFromPoint(r.left + 6, r.top + 40); if (!t || t.closest('.card') !== c) out.push('carte non cliquable : ' + name(c)); }
  }
  return out;
}

(async () => {
  if (dir) fs.mkdirSync(dir, { recursive: true });
  for (const [w, h] of VIEWPORTS) {
    const g = await openGame({ width: w, height: h }, {}, { hash: '#debug', init: watchBook, touch: w < 900 && h < 900 });
    // Toutes les pages du livre déjà lues (ids lus dans la page) : aucun livre ne s'ouvre pendant la mesure
    await g.page.evaluate(() => localStorage.setItem('edp-meta-v1', JSON.stringify({ earned: 100, book: BOOK.map(p => p.id) })));
    await g.page.reload(); await g.page.waitForTimeout(200);
    const p = g.page, tag = `${w}x${h}`;
    await p.mouse.move(0, 0);
    const check = async (label, combat = false) => {
      await p.waitForTimeout(150);
      // on mesure la position finale : attendre la fin de la distribution des cartes (éventail)
      await p.waitForFunction(() => !document.getAnimations().some(a => a.animationName === 'deal' && a.playState === 'running'));
      if (dir) await p.screenshot({ path: path.join(dir, `${label}-${tag}.png`) });
      (await p.evaluate(audit, combat)).forEach(m => fails.push(`${tag} ${label} : ${m}`));
    };
    await check('titre');
    await p.evaluate(() => __edp.screen('map')); await check('carte');
    await p.evaluate(() => __edp.screen('shop')); await check('boutique');
    await p.evaluate(() => __edp.screen('reward')); await check('recompense');
    await p.evaluate(() => __edp.screen('rest')); await check('repos');
    await p.evaluate(() => __edp.screen('event', 'puits')); await check('evenement');
    await p.evaluate(() => __edp.debugCombat(['apophis'], 10)); await check('combat-boss', true);
    await p.evaluate(() => __edp.debugCombat(['satyre', 'harpie'], 10)); await check('combat-2', true);
    await p.evaluate(() => __edp.debugCombat(['chacal', 'chacal'], 5)); await check('combat-2-main5', true);
    await p.click('#btn-book'); await check('sommaire');
    if (w < 900 && h < 900) { // infobulle au doigt : un appui sur une relique l'affiche, dans l'écran
      await p.click('#book-ok'); await p.tap('.hud .relic');
      const t = await p.$eval('#tip', e => ({ on: e.classList.contains('on'), r: e.getBoundingClientRect().toJSON() }));
      if (!t.on || t.r.left < 0 || t.r.right > w || t.r.top < 0) fails.push(`${tag} infobulle tactile absente ou hors écran`);
    }
    if (g.errors.length) fails.push(`${tag} erreurs JS : ${g.errors.join(' | ')}`);
    await g.browser.close();
  }
  if (fails.length) { console.log('FAIL (' + fails.length + ')\n' + fails.join('\n')); process.exit(1); }
  console.log('layout PASS');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
