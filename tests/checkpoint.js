'use strict';
const assert = require('node:assert/strict');
const { openGame } = require('./helpers');

(async () => {
  const { browser, page, errors } = await openGame(undefined, undefined, { hash: '#debug' });
  await page.evaluate(() => {
    const meta = JSON.parse(localStorage.getItem('edp-meta-v1'));
    meta.book = BOOK.map(p => p.id);
    localStorage.setItem('edp-meta-v1', JSON.stringify(meta));
  });
  await page.reload();
  await page.click('.char[data-id="hoplite"]');
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('edp-run-v1')));
  assert.equal(before.version, 1);
  // Deux jours d'absence ne comptent pas dans la durée de la partie
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('edp-run-v1'));
    s.run.stats.start -= 2 * 864e5;
    localStorage.setItem('edp-run-v1', JSON.stringify(s));
  });
  await page.reload();
  await page.click('#resume-run');
  assert.ok(await page.evaluate(() => Date.now() - __edp.run.stats.start) < 60000, 'Durée sans le temps d\'absence');
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('edp-run-v1')));
  for (const s of [before, after]) { delete s.elapsed; delete s.run.stats.start; } // horloge : varie à chaque reprise
  assert.deepEqual(after, before, 'La reprise conserve la carte, le deck et le hasard');
  await page.evaluate(() => __edp.screen('event', 'stupa'));
  const gold = await page.evaluate(() => __edp.run.gold);
  await page.click('.event .choice:first-child');
  await page.click('#m-close');
  assert.equal(await page.evaluate(() => __edp.run.gold), gold, 'Annuler rend les pièces');
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('checkpoint PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
