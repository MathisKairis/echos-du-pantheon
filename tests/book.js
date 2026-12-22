'use strict';
// Livre tutoriel : pages au bon moment, sommaire, stockage indisponible, méta corrompue. node tests/book.js
const { chromium } = require('playwright');
const { openGame, screenOf } = require('./helpers');
const URL = require('node:url').pathToFileURL(require('node:path').join(__dirname, '..', 'index.html')).href;
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const bookText = page => page.$eval('.book', e => e.textContent).catch(() => '');

(async () => {
  // (a) méta vierge : la quête s'ouvre au début de la partie
  const { browser, page, errors } = await openGame({ width: 1280, height: 800 }, {});
  await page.click('.char[data-id=hoplite]');
  await page.waitForSelector('.book');
  check((await bookText(page)).includes('Ta quête'), '(a) 1re page != Ta quête');
  check(await page.evaluate(() => document.getElementById('app').inert && !!document.activeElement.closest('.book')), '(a) focus non piégé dans le livre');
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
  check(await page.evaluate(() => !!document.activeElement.closest('.book')), '(a) Tab sort du livre');
  await page.focus('#book-next'); await page.keyboard.press('Enter'); // Entrée sur ▶ tourne la page, ne ferme pas
  check((await bookText(page)).includes('Le chemin'), '(a) 2e page != Le chemin (Entrée sur ▶)');
  await page.click('#book-ok');
  check(!(await page.$('.book')), '(a) #book-ok ne ferme pas le livre');
  check(await page.evaluate(() => !document.getElementById('app').inert), '(a) #app reste inert après fermeture');

  // (b) après rechargement, les pages vues ne se rouvrent pas
  await page.reload(); await page.waitForTimeout(200);
  await page.click('#resume-run'); await page.waitForTimeout(300);
  check(!(await page.$('.book')), '(b) livre rouvert sur la carte alors que déjà lu');

  // (c) entrée en combat : une seule fenêtre, 3 pages, clavier bloqué
  await page.click('.mnode.can'); await page.waitForSelector('.book');
  check(await screenOf(page) === 'book', '(c) pas de livre en combat');
  const titleOnTop = () => page.$eval('.book-text h2', h => {
    const r = h.getBoundingClientRect();
    return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.book');
  });
  check(await titleOnTop(), '(c) titre du livre masqué (bannière par-dessus ?)');
  check(!(await page.$('.banner')), '(c) bannière affichée pendant le livre guidé');
  await page.keyboard.press('1'); await page.keyboard.press('e'); await page.waitForTimeout(200);
  check(await page.$$eval('.hand .card', c => c.length) === 5, '(c) le clavier joue des cartes sous le livre');
  check(!(await page.$('#btn-end[disabled]')), '(c) E termine le tour sous le livre');
  await page.click('#book-next'); await page.click('#book-next');
  check(await page.$$eval('.book', b => b.length) === 1, '(c) plusieurs fenêtres de livre');
  check((await bookText(page)).includes('3 / 3'), '(c) "3 / 3" absent en dernière page');
  await page.click('#book-ok');
  check(!!(await page.$('.banner')), '(c) la bannière « Votre tour » ne se joue pas après fermeture du livre');

  // (d) le bouton 📖 ouvre le sommaire des 12 pages
  await page.click('#btn-book'); await page.waitForSelector('.book');
  const titles = await page.$$eval('.book .toc-item', b => b.length);
  check(titles === 12, `(d) sommaire : ${titles} titres au lieu de 12`);
  await page.click('.toc-item[data-page="5"]');
  check(!!(await page.$('.book .book-text h2')), '(d) page du sommaire non lisible');
  await page.click('#book-toc'); await page.click('#book-reset');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('edp-meta-v1')).book.length) === 0, '(d) #book-reset ne vide pas meta.book');
  await page.click('#book-ok');
  check(!errors.length, '(a-d) erreurs : ' + errors.join(' | '));
  await browser.close();

  // (e) localStorage qui throw : le livre s'ouvre quand même, 0 erreur
  {
    const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
    await p.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('quota'); }; });
    await p.goto(URL); await p.waitForTimeout(200);
    await p.click('.char[data-id=hoplite]'); await p.waitForTimeout(300);
    check(!!(await p.$('.book')), '(e) pas de livre si le stockage throw');
    await p.click('#book-ok');
    check(await screenOf(p) === 'map', '(e) carte absente après fermeture');
    check(!errs.length, '(e) erreurs : ' + errs.join(' | '));
    await b.close();
  }

  // (f) méta corrompue : la partie démarre, aucun HTML injecté, 0 erreur
  for (const raw of ['{"bless":null,"shards":"<img src=x onerror=window.__pwn=1>","earned":"abc","runs":"1e999","book":"x"}', 'pas du json', '[1,2]', 'null']) {
    const g = await openGame({ width: 1280, height: 800 }, {});
    await g.page.evaluate(r => localStorage.setItem('edp-meta-v1', r), raw);
    await g.page.reload(); await g.page.waitForTimeout(200);
    check(await g.page.$eval('.meta-bar', e => e.textContent.includes('✧ 0 Éclats')), `(f) ${raw} : éclats non remis à 0`);
    await g.page.click('.char[data-id=hoplite]'); await g.page.waitForTimeout(300);
    if (await g.page.$('.book')) await g.page.click('#book-ok');
    check(await screenOf(g.page) === 'map', `(f) ${raw} : la partie ne démarre pas`);
    check(!(await g.page.evaluate(() => window.__pwn)), `(f) ${raw} : HTML injecté exécuté`);
    check(!g.errors.length, `(f) ${raw} : erreurs : ` + g.errors.join(' | '));
    await g.browser.close();
  }

  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('book PASS');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
