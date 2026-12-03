'use strict';
// Conforts : annuler une carte (clic droit, Échap, appui long), vitesse du tour ennemi, statistiques de fin de partie.
// node tests/confort.js ; SHOTS_DIR=... pour les captures de l'écran de fin.
const path = require('path');
const { openGame } = require('./helpers');
const dir = process.env.SHOTS_DIR;
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };

async function open(viewport, extra = {}) {
  const g = await openGame(viewport, {}, { hash: '#debug', touch: viewport.width < 800 });
  await g.page.evaluate(x => localStorage.setItem('edp-meta-v1', JSON.stringify({ earned: 100, book: BOOK.map(p => p.id), ...x })), extra);
  await g.page.reload(); await g.page.waitForTimeout(200);
  return g;
}
const frappe = '.hand .card:not(.nope):has-text("Frappe")';
const sel = p => p.evaluate(() => !!__edp.C.sel);
const pick = p => p.$eval(frappe, e => e.click());

(async () => {
  // 1. Annuler la carte sélectionnée
  {
    const g = await open({ width: 1280, height: 800 }), p = g.page;
    await p.evaluate(() => { __edp.fast = true; __edp.debugCombat(['satyre', 'harpie'], 10); });
    await pick(p); check(await sel(p), '(1) carte à cible non sélectionnée');
    await p.click('.arena', { button: 'right' });
    check(!(await sel(p)), '(1) clic droit n\'annule pas');
    await pick(p); await p.keyboard.press('Escape');
    check(!(await sel(p)), '(1) Échap n\'annule pas');
    // Échap ferme d'abord le livre, la carte reste sélectionnée
    await pick(p); await p.click('#btn-book'); await p.keyboard.press('Escape');
    check(!(await p.$('.book')) && await sel(p), '(1) Échap : le livre doit se fermer en priorité');
    await p.keyboard.press('Escape');
    check(!(await sel(p)), '(1) Échap après le livre n\'annule pas');
    check(!g.errors.length, '(1) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }
  // 1b. Appui long au toucher (et un appui bref ne l'annule pas)
  {
    const g = await open({ width: 390, height: 844 }), p = g.page;
    await p.evaluate(() => { __edp.fast = true; __edp.debugCombat(['satyre', 'harpie'], 10); });
    const press = (ms, s) => p.evaluate(async ([ms, s]) => {
      const el = document.querySelector(s), o = { pointerType: 'touch', bubbles: true, clientX: 10, clientY: 10 };
      el.dispatchEvent(new PointerEvent('pointerdown', o));
      await new Promise(r => setTimeout(r, ms));
      el.dispatchEvent(new PointerEvent('pointerup', o));
      document.querySelector(s)?.click(); // le clic qui suit le relâchement
    }, [ms, s]);
    await pick(p);
    await press(80, '.arena');
    check(await sel(p), '(1b) un appui bref annule la sélection');
    await press(550, `.hand .card[data-uid="${await p.evaluate(() => __edp.C.hand.find(c => c.id === 'frappe').uid)}"]`);
    check(!(await sel(p)), '(1b) appui long n\'annule pas (ou le clic suivant resélectionne)');
    await pick(p); check(await sel(p), '(1b) sélection impossible après un appui long');
    // Appui long dans le livre ouvert : la page avance, la sélection derrière reste
    await p.evaluate(() => document.getElementById('btn-book').click());
    await p.click('[data-page="0"]');
    await press(550, '#book-next');
    check(await p.textContent('.book-n') === `2 / ${await p.evaluate(() => BOOK.length)}`, '(1b) appui long sur ▶ du livre : la page n\'avance pas');
    check(await sel(p), '(1b) appui long dans le livre annule la sélection derrière');
    await p.click('#book-ok');
    check(!g.errors.length, '(1b) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  // 2. Vitesse du tour ennemi : réglage ⚙, mémorisé, validé, effectif
  {
    const g = await open({ width: 1280, height: 800 }, { speed: 'turbo' }), p = g.page;
    check(await p.evaluate(() => JSON.parse(localStorage.getItem('edp-meta-v1')).speed) === 'turbo', '(2) préparation');
    await p.click('#btn-set');
    check(await p.getAttribute('[data-speed=normal]', 'aria-pressed') === 'true', '(2) valeur invalide non ramenée à Normale');
    await p.click('[data-speed=instant]');
    await p.keyboard.press('Escape');
    check(!(await p.$('.modal')), '(2) Échap ne ferme pas les réglages');
    await p.reload(); await p.waitForTimeout(200);
    check(await p.evaluate(() => JSON.parse(localStorage.getItem('edp-meta-v1')).speed) === 'instant', '(2) réglage non mémorisé');
    const turn = () => p.evaluate(async () => {
      __edp.fast = true; __edp.debugCombat(['satyre'], 5);
      __edp.run.hp = __edp.run.maxHp = 999;
      const t = performance.now();
      document.getElementById('btn-end').click();
      await new Promise(r => setTimeout(r, 0));
      while (__edp.busy) await new Promise(r => setTimeout(r, 10));
      return performance.now() - t;
    });
    const fast = await turn();
    check(fast < 250, `(2) Instantanée trop lente : ${Math.round(fast)} ms`);
    await p.evaluate(() => __edp.screen('map'));
    await p.click('.hud #btn-set'); await p.click('[data-speed=normal]'); await p.click('#set-close');
    const slow = await turn();
    check(slow > 1000, `(2) Normale trop rapide : ${Math.round(slow)} ms`);
    check(!g.errors.length, '(2) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  // 3. Statistiques comptées pendant la partie, affichées en fin de partie
  for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const g = await open(vp, { speed: 'instant' }), p = g.page, tag = `${vp.width}x${vp.height}`;
    await p.evaluate(() => { __edp.fast = true; __edp.debugCombat(['chacal'], 10); __edp.C.enemies[0].hp = __edp.C.enemies[0].maxHp = 99; __edp.C.enemies[0].intent = { n: 'Test', a: 30 }; });
    await pick(p); await p.waitForTimeout(50);
    const s = await p.evaluate(() => __edp.run.stats);
    check(s.cards === 1 && s.played.frappe === 1 && s.dealt > 0, `(3) ${tag} stats après une Frappe : ${JSON.stringify(s)}`);
    await p.click('#btn-end');
    await p.waitForFunction(() => !__edp.busy);
    check(await p.evaluate(() => __edp.run.stats.taken) > 0, `(3) ${tag} dégâts subis non comptés`);
    await p.evaluate(() => { __edp.run.hp = 0; }); // la carte suivante déclenche la défaite
    await pick(p);
    await p.waitForSelector('.end .stats', { timeout: 3000 });
    const txt = await p.textContent('.end .stats');
    for (const w of ['Dégâts infligés', 'Dégâts subis', 'Cartes jouées', 'Carte la plus jouée', 'Frappe (×2)', 'Ennemis vaincus', 'Or gagné', 'Étage atteint', 'Durée'])
      check(txt.includes(w), `(3) ${tag} « ${w} » absent de l'écran de fin`);
    const over = await p.evaluate(() => [...document.querySelectorAll('.end .stats span')].some(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth)
      || document.documentElement.scrollWidth > innerWidth);
    check(!over, `(3) ${tag} statistiques qui débordent`);
    if (dir) await p.screenshot({ path: path.join(dir, `fin-${tag}.png`), fullPage: true });
    check(!g.errors.length, `(3) ${tag} erreurs : ` + g.errors.join(' | '));
    await g.browser.close();
  }

  if (fails.length) { console.log('ÉCHEC confort :\n- ' + fails.join('\n- ')); process.exit(1); }
  console.log('OK confort : annulation (clic droit, Échap, appui long), vitesse du tour ennemi, statistiques de fin');
})();
