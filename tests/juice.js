'use strict';
// Fluidité : vol de carte, éventail, traînée de vie, dissolution, secousse, fondu, son coupé persistant, mouvement réduit.
// node tests/juice.js ; SHOTS_DIR=... pour les captures en cours d'animation.
const path = require('path');
const { openGame, watchBook } = require('./helpers');
const dir = process.env.SHOTS_DIR;
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };

// Partie #debug, toutes les pages du livre déjà lues (aucune fenêtre ne gêne)
async function open(viewport, extra = {}, init = null) {
  const g = await openGame(viewport, {}, { hash: '#debug', init: watchBook, touch: viewport.width < 800 });
  await g.page.evaluate(x => localStorage.setItem('edp-meta-v1', JSON.stringify({ earned: 100, book: BOOK.map(p => p.id), ...x })), extra);
  if (init) await g.page.addInitScript(init);
  await g.page.reload(); await g.page.waitForTimeout(200);
  return g;
}
const frappe = '.hand .card:not(.nope):has-text("Frappe")';
const attaque = '.hand .card.attaque:not(.nope)'; // toujours présente : 4 cartes sur 10 seulement ne sont pas des attaques
const handSize = p => p.$$eval('.hand .card', c => c.length);

(async () => {
  // 1. Son coupé : bouton sur le titre, persistant après rechargement
  {
    const g = await open({ width: 1280, height: 800 });
    await g.page.click('#btn-mute');
    check(await g.page.getAttribute('#btn-mute', 'aria-label') === 'Activer le son', '(1) aria-label après coupure');
    check(await g.page.getAttribute('#btn-mute', 'aria-pressed') === 'true', '(1) aria-pressed != true');
    check(await g.page.evaluate(() => document.activeElement.id) === 'btn-mute', '(1) le focus quitte le bouton son');
    await g.page.keyboard.press('Enter'); // au clavier : rebascule, focus conservé
    check(await g.page.getAttribute('#btn-mute', 'aria-pressed') === 'false' && await g.page.evaluate(() => document.activeElement.id) === 'btn-mute', '(1) bascule au clavier');
    await g.page.keyboard.press('Enter');
    await g.page.reload(); await g.page.waitForTimeout(200);
    check(await g.page.getAttribute('#btn-mute', 'aria-label') === 'Activer le son', '(1) son coupé non persistant');
    check(await g.page.evaluate(() => JSON.parse(localStorage.getItem('edp-meta-v1')).mute === true), '(1) meta.mute != true');
    await g.page.evaluate(() => __edp.screen('map'));
    check(!!(await g.page.$('.hud #btn-mute')), '(1) #btn-mute absent du HUD');
    check(!g.errors.length, '(1) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  // 2. Mouvements normaux, aux deux tailles (captures en cours d'animation)
  for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const g = await open(vp), p = g.page, tag = `${vp.width}x${vp.height}`;
    // main de 10 = tout le deck (5 Frappe garanties) ; seules les 5 cartes ajoutées au 2e rendu sont distribuées
    await p.evaluate(() => __edp.debugCombat(['harpie'], 10));
    check(await p.$$eval('.hand .card.deal', c => c.length) === 5, `(2) ${tag} pioche : seules les 5 nouvelles cartes en éventail`);
    await p.waitForTimeout(450);
    await p.$eval(frappe, e => e.click()); // main recouverte (et carte survolée agrandie) : clic direct
    await p.waitForTimeout(110);
    check(!!(await p.$('.card.flying')), `(2) ${tag} pas de carte en vol`);
    if (dir) await p.screenshot({ path: path.join(dir, `anim-vol-${tag}.png`) });
    await p.waitForFunction(() => document.querySelectorAll('.hand .card').length === 9, null, { timeout: 2000 });
    const bar = await p.$eval('.foe .bar', b => ({ trail: b.querySelector('.trail').getBoundingClientRect().width, fill: b.querySelector('.fill').getBoundingClientRect().width }));
    check(bar.trail > bar.fill + 1, `(2) ${tag} pas de traînée blanche (${bar.trail} / ${bar.fill})`);
    check(await p.$$eval('.hand .card.deal', c => c.length) === 0, `(2) ${tag} animation d'entrée rejouée sur des cartes déjà en main`);
    if (dir) { await p.waitForTimeout(120); await p.screenshot({ path: path.join(dir, `anim-coup-${tag}.png`) }); }
    // Gros coup : secousse ; coup fatal : dissolution
    await p.waitForTimeout(300);
    await p.evaluate(() => { __edp.C.P.st.str = 30; });
    if (await p.$(frappe)) {
      await p.$eval(frappe, e => e.click()); // main recouverte (et carte survolée agrandie) : clic direct
      await p.waitForFunction(() => document.querySelectorAll('.hand .card').length === 8, null, { timeout: 2000 });
      check(await p.evaluate(() => document.getElementById('app').classList.contains('shake')), `(2) ${tag} pas de secousse à ≥ 15 dégâts`);
      check(!!(await p.$('.foe.dying')), `(2) ${tag} l'ennemi vaincu ne se dissout pas`);
      if (dir) { await p.waitForTimeout(150); await p.screenshot({ path: path.join(dir, `anim-dissolution-${tag}.png`) }); }
    } else fails.push(`(2) ${tag} pas de 2e Frappe en main`);
    // Fondu : à l'arrivée sur un écran, pas à un nouveau rendu du même écran
    await p.waitForTimeout(1200);
    await p.evaluate(() => { __edp.screen('shop'); __edp.run.gold = 999; });
    check(!!(await p.$('.screen.shop.enter')), `(2) ${tag} pas de fondu à l'entrée de la boutique`);
    await p.evaluate(() => { __edp.screen('shop'); });
    await p.click('.shop-item:not(.sold)');
    check(!(await p.$('.screen.shop.enter')), `(2) ${tag} fondu rejoué après un achat`);
    check(!g.errors.length, `(2) ${tag} erreurs : ` + g.errors.join(' | '));
    await g.browser.close();
  }

  // 3. Mouvement réduit : ni vol ni secousse, la carte s'applique tout de suite
  {
    const g = await open({ width: 1280, height: 800 }), p = g.page;
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.evaluate(() => {
      __edp.debugCombat(['cyclope'], 5); __edp.C.P.st.str = 30;
      window.__flew = false;
      new MutationObserver(() => { if (document.querySelector('.card.flying')) window.__flew = true; }).observe(document.body, { childList: true });
    });
    await p.$eval(attaque, e => e.click()); // main recouverte (et carte survolée agrandie) : clic direct
    check(await handSize(p) === 4, '(3) la carte ne s\'applique pas immédiatement');
    check(!(await p.evaluate(() => window.__flew)), '(3) carte en vol malgré le mouvement réduit');
    check(!(await p.evaluate(() => document.getElementById('app').classList.contains('shake'))), '(3) secousse malgré le mouvement réduit');
    check(!g.errors.length, '(3) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  // 4. Element.animate qui plante : la carte s'applique quand même, le combat continue (pas de blocage busy)
  {
    const g = await open({ width: 1280, height: 800 }, {}, () => { Element.prototype.animate = () => { throw new Error('animate KO'); }; }), p = g.page;
    await p.evaluate(() => __edp.debugCombat(['harpie'], 5));
    await p.waitForTimeout(450);
    await p.$eval(attaque, e => e.click());
    await p.waitForTimeout(100);
    check(await handSize(p) === 4, '(4) carte non appliquée quand animate échoue');
    check(!(await p.evaluate(() => __edp.busy)), '(4) busy reste bloqué');
    await p.click('#btn-end');
    await p.waitForFunction(() => document.querySelectorAll('.hand .card').length === 5 && !document.querySelector('#btn-end[disabled]'), null, { timeout: 8000 })
      .catch(() => fails.push('(4) le tour suivant ne revient pas'));
    check(!g.errors.length, '(4) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  // 5. Personnages vivants et particules : respiration désynchronisée, flash blanc au coup reçu, particules plafonnées ; tout coupé en mouvement réduit
  {
    const g = await open({ width: 1280, height: 800 }), p = g.page;
    await p.evaluate(() => __edp.debugCombat(['harpie', 'satyre'], 10));
    const br = await p.$$eval('.ent .unit', us => us.map(u => ({ name: u.matches('canvas.warp') ? 'idle' : getComputedStyle(u).animationName, d: getComputedStyle(u.closest('.ent')).getPropertyValue('--bd') })));
    check(br.every(b => b.name === 'idle'), '(5) respiration absente : ' + JSON.stringify(br));
    check(new Set(br.map(b => b.d)).size > 1, '(5) toutes les entités respirent au même rythme');
    // Coup reçu : animation « hurt » dont les ~80 premières ms rendent le sprite blanc
    await p.evaluate(() => __edp.debugCombat(['cyclope'], 10)); // une seule cible qui survit au coup
    await p.$eval(frappe, e => e.click());
    await p.waitForSelector('.foe.hurt .unit', { timeout: 2000 }).catch(() => {});
    const flash = await p.evaluate(() => {
      const u = document.querySelector('.foe.hurt .unit'), a = u?.getAnimations().find(x => x.animationName === 'hurt');
      if (!a) return null;
      a.pause(); a.currentTime = 40; return getComputedStyle(u).filter;
    });
    check(/invert\(1\)/.test(flash || ''), '(5) pas de flash blanc au coup reçu : ' + flash);
    check(await p.$$eval('.ent.player.lunge', e => e.length) === 1, '(5) le héros ne prend pas d\'élan en attaquant');
    // Bombardement d'impacts : jamais plus de 40 particules
    let max = 0;
    for (let k = 0; k < 12; k++) {
      await p.evaluate(() => __edp.debugCombat(['cyclope'], 10));
      await p.evaluate(() => { __edp.C.P.st.str = 30; });
      if (await p.$(frappe)) await p.$eval(frappe, e => e.click());
      max = Math.max(max, await p.$$eval('#fx > *', e => e.length));
    }
    check(max > 0 && max <= 40, `(5) particules : ${max} (attendu entre 1 et 40)`);
    await p.waitForTimeout(1500); // braises d'ambiance
    check(await p.$$eval('#fx .ember', e => e.length) > 0, '(5) pas de braises d\'ambiance en combat');
    // Mouvement réduit : ni respiration, ni particules, ni parallaxe ; le flash reste
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.evaluate(() => __edp.debugCombat(['cyclope'], 10));
    check(await p.$$eval('.ent:not(.hurt) .unit', us => us.every(u => getComputedStyle(u).animationName === 'none')), '(5) respiration malgré le mouvement réduit');
    check(await p.$eval('.combat', c => getComputedStyle(c, '::before').animationName) === 'none', '(5) dérive du décor malgré le mouvement réduit');
    check(await p.evaluate(() => !document.getElementById('fx') || getComputedStyle(document.getElementById('fx')).display === 'none'), '(5) particules visibles malgré le mouvement réduit');
    await p.$eval(frappe, e => e.click());
    check(await p.evaluate(() => document.querySelector('.foe.hurt .unit') ? getComputedStyle(document.querySelector('.foe.hurt .unit')).animationName : 'none') === 'flash', '(5) pas de flash minimal en mouvement réduit');
    check(!g.errors.length, '(5) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  // 6. Récompenses : enchaînement, ennemi vaincu, coup reçu, pièces ; rien de tout cela en mouvement réduit
  {
    const g = await open({ width: 1280, height: 800 }), p = g.page;
    await p.evaluate(() => { __edp.debugCombat(['cyclope'], 10); __edp.C.energy = 9; });
    for (let k = 1; k <= 4; k++) {
      await p.$eval(attaque, e => e.click());
      await p.waitForFunction(k => __edp.C.chain === k && !__edp.busy, k, { timeout: 2000 });
    }
    check(!!(await p.$('.chain-indicator.t2.pop')), '(6) enchaînement x4 sans palier ni animation');
    await p.evaluate(() => { document.querySelector('#btn-deck').click(); document.querySelector('#m-close').click(); });
    await p.evaluate(() => { __edp.C.enemies[0].hp = 1; __edp.C.enemies[0].block = 0; });
    await p.$eval(attaque, e => e.click());
    await p.waitForSelector('.screen-flash.gold', { state: 'attached', timeout: 2000 }).catch(() => fails.push('(6) pas d\'éclat au dernier ennemi vaincu'));
    check(await p.$$eval('#fx .soul', e => e.length) > 0, '(6) pas de gerbe dorée');
    await p.waitForSelector('.screen.reward', { timeout: 4000 });
    const total = await p.evaluate(() => __edp.run.gold), gold = () => p.$eval('.hud-gold', e => parseInt(e.textContent.replace(/\D/g, ''), 10));
    check(await gold() < total, '(6) le compteur d\'or ne défile pas');
    await p.waitForSelector('#fx .coin', { state: 'attached', timeout: 1000 }).catch(() => fails.push('(6) pas de pièces'));
    await p.waitForSelector('.hud-gold.gain', { timeout: 4000 }).catch(() => fails.push('(6) compteur d\'or jamais terminé'));
    check(await gold() === total, '(6) compteur d\'or final faux');
    // Coup reçu, PV bas
    // Voile de 450 ms : on note son apparition, le guetter depuis le test le raterait sur une machine chargée
    await p.evaluate(() => {
      window.__pain = 0;
      new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => { if (n.className === 'screen-flash pain') window.__pain++; }))).observe(document.body, { childList: true });
    });
    await p.evaluate(() => { __edp.debugCombat(['harpie'], 5); __edp.run.hp = 15; __edp.C.enemies[0].intent = { n: 'Test', a: 8 }; __edp.C.P.block = 0; });
    await p.click('#btn-end');
    await p.waitForFunction(() => window.__pain === 1, null, { timeout: 5000 }).catch(() => fails.push('(6) pas de voile au coup reçu'));
    check(!!(await p.$('.combat.danger')), '(6) pas d\'alerte PV bas');
    await p.waitForFunction(() => !__edp.busy);
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.evaluate(() => { document.querySelectorAll('.screen-flash').forEach(e => e.remove()); __edp.screen('reward'); });
    check(await gold() === await p.evaluate(() => __edp.run.gold), '(6) compteur animé malgré le mouvement réduit');
    check(!(await p.$('.screen-flash')), '(6) éclat malgré le mouvement réduit');
    check(!g.errors.length, '(6) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  // 7. Sprites animés par bandes : le corps bouge, les pieds restent au sol ; image fixe en mouvement réduit
  {
    const g = await open({ width: 1280, height: 800 }, {}, () => {
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      window.__rows = {};
      CanvasRenderingContext2D.prototype.drawImage = function (img, sx, sy, sw, sh, dx, ...r) {
        if (sx === 0 && this.canvas.dataset.id === 'hero_hoplite') (window.__rows[sy] ||= new Set()).add(dx);
        return draw.call(this, img, sx, sy, sw, sh, dx, ...r);
      };
    }), p = g.page;
    await p.evaluate(() => __edp.debugCombat(['astrel', 'cobra'], 5));
    await p.waitForFunction(() => document.querySelectorAll('canvas.unit.warp').length === 3, null, { timeout: 3000 }).catch(() => fails.push('(7) sprites non animés'));
    await p.waitForTimeout(1500);
    const rows = await p.evaluate(() => { const k = Object.keys(__rows).map(Number).sort((a, b) => a - b), n = y => __rows[y].size; return { feet: n(k.at(-1)), body: Math.max(...k.map(n)) }; });
    check(rows.body >= 5, '(7) le corps ne bouge pas : ' + JSON.stringify(rows));
    check(rows.feet <= 2, '(7) les pieds glissent : ' + JSON.stringify(rows));
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.evaluate(() => __edp.debugCombat(['astrel'], 5));
    check(!(await p.$('canvas.warp')) && !!(await p.$('.player img.unit')), '(7) sprite animé malgré le mouvement réduit');
    check(!g.errors.length, '(7) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('juice PASS' + (dir ? ' (captures : ' + dir + ')' : ''));
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
