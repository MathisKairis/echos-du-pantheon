'use strict';
// Cas QA du livre : déclencheurs simultanés, page « effets » hors tour ennemi, stockage cassé + méta corrompue,
// textes affichés, captures (si SHOTS_DIR). node tests/qa-book.js
const fs = require('fs'), path = require('path');
const { openGame, botStep, screenOf, watchBook } = require('./helpers');
const IDS = 'quete chemin cartes ennemi armure effets recompense autel marchand oracle tresors eclats'.split(' ');
const metaSeen = (...unseen) => ({ shards: 0, earned: 100, runs: 0, wins: 0, bless: {}, book: IDS.filter(id => !unseen.includes(id)) });
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const dbg = { hash: '#debug', init: watchBook };
const finish = async (g, label) => {
  const viol = await g.page.evaluate(() => window.__viol || []);
  check(!viol.length, `${label} : ${[...new Set(viol)].join(' | ')}`);
  check(!g.errors.length, `${label} : erreurs JS : ${g.errors.join(' | ')}`);
  await g.browser.close();
};

(async () => {
  // 2. Relique + potion + écran reward en même temps → une seule fenêtre, pages fusionnées
  {
    const g = await openGame({ width: 1280, height: 800 }, metaSeen('recompense', 'tresors'), dbg);
    await g.page.evaluate(() => { __edp.debugCombat(['cyclope'], 10); __edp.run.floor = 0; __edp.C.enemies[0].hp = 1; });
    check(!(await g.page.$('.book')), '(2) livre ouvert avant la victoire');
    await g.page.click('.hand .card:not(.nope):has-text("Frappe")');
    await g.page.waitForSelector('.reward', { timeout: 5000 });
    await g.page.waitForTimeout(200);
    check(await g.page.$$eval('.book', b => b.length) === 1, '(2) pas exactement une fenêtre .book sur la récompense');
    check((await g.page.$eval('.book', b => b.textContent).catch(() => '')).includes('1 / 2'), '(2) pages loot + reward non fusionnées (1 / 2 attendu)');
    await finish(g, '(2)');
  }

  // 3. Statut infligé pendant le tour ennemi → page « effets » seulement après, quand le joueur reprend la main
  {
    const g = await openGame({ width: 1280, height: 800 }, metaSeen('effets'), dbg);
    await g.page.evaluate(() => __edp.debugCombat(['sphinx'], 5)); // 1re action du Sphinx : Énigme (Faiblesse + Vulnérable)
    check(!(await g.page.$('.book')), '(3) page effets ouverte sans statut');
    await g.page.click('#btn-end');
    await g.page.waitForSelector('.book', { timeout: 8000 }).catch(() => {});
    check(!!(await g.page.$('.book')) && (await g.page.$eval('.book', b => b.textContent)).includes('Les effets'), '(3) page effets jamais ouverte');
    check(await g.page.evaluate(() => !__edp.busy), '(3) livre ouvert alors que le tour ennemi tourne');
    await finish(g, '(3)'); // __viol : livre apparu pendant busy
  }

  // 4. localStorage qui throw ET méta corrompue : une partie complète au bot
  {
    const g = await openGame({ width: 1280, height: 800 }, {}, dbg);
    await g.page.evaluate(() => localStorage.setItem('edp-meta-v1', '{"bless":null,"shards":"<img src=x onerror=window.__pwn=1>","earned":"abc","book":42}'));
    await g.page.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('quota'); }; });
    await g.page.reload(); await g.page.waitForTimeout(200);
    let s = '', steps = 0;
    while (s !== 'end' && steps++ < 2500) s = await botStep(g.page, 'hoplite');
    check(s === 'end', `(4) partie non terminée en ${steps} étapes (écran ${s})`);
    check(!(await g.page.evaluate(() => window.__pwn)), '(4) HTML injecté exécuté');
    await finish(g, '(4)');
  }

  // 5. Textes affichés : PV de l'Hoplite sur l'écran de sélection
  {
    const g = await openGame({ width: 1280, height: 800 });
    check((await g.page.$eval('.char[data-id=hoplite] em', e => e.textContent)).includes('90 PV'), '(5) Hoplite : 90 PV non affiché');
    await finish(g, '(5)');
  }

  // 6. Captures du livre (relecture visuelle) si SHOTS_DIR est défini
  const dir = process.env.SHOTS_DIR;
  if (dir) {
    fs.mkdirSync(dir, { recursive: true });
    for (const [w, h] of [[1280, 800], [390, 844]]) {
      const g = await openGame({ width: w, height: h }, {});
      const shot = name => g.page.screenshot({ path: path.join(dir, `book-${name}-${w}x${h}.png`) });
      await g.page.click('.char[data-id=hoplite]'); await g.page.waitForSelector('.book'); await shot('quete');
      await g.page.click('#book-ok'); await g.page.click('.mnode.can'); await g.page.waitForSelector('.book');
      await g.page.click('#book-next'); await g.page.click('#book-next'); await shot('combat');
      await g.page.click('#book-ok'); await g.page.click('#btn-book'); await g.page.waitForSelector('.book .toc-item'); await shot('sommaire');
      await finish(g, '(6) ' + w);
    }
  }

  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('qa-book PASS' + (dir ? ' (captures : ' + dir + ')' : ''));
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
