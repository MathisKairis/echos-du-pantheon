'use strict';
const assert = require('node:assert/strict');
const { openGame } = require('./helpers');
(async () => {
  const { browser, page, errors } = await openGame(undefined, undefined, { hash: '#debug' });
  await page.evaluate(() => {
    __edp.debugCombat(['apophis']);
    document.querySelector('#book-ok')?.click();
  });
  assert.equal(await page.locator('.cinema-intro.boss').count(), 1);
  await page.evaluate(() => {
    __edp.C.enemies[0].hp = Math.floor(__edp.C.enemies[0].maxHp / 2);
    __edp.C.chain = 3;
    document.querySelector('#btn-deck').click();
    document.querySelector('#m-close').click();
    document.querySelector('#btn-end').click();
  });
  await page.waitForFunction(() => !__edp.busy);
  await page.waitForFunction(() => document.querySelector('.combat.awakened'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => VisualEffects.cinema('Test'));
  assert.equal(await page.locator('.cinema-intro:visible').count(), 0);
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('visual-effects PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
