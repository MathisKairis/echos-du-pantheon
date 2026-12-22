'use strict';
const assert = require('node:assert/strict');
const { openGame } = require('./helpers');
(async () => {
  const { browser, page, errors } = await openGame(undefined, undefined, { hash: '#debug' });
  const result = await page.evaluate(async () => {
    __edp.debugCombat(['harpie']);
    const c = __edp.C;
    c.P.block = 0; c.P.st.vuln = 1; c.P.st.weak = 1;
    c.enemies[0].intent = { n: 'Test', a: 8, weak: 1 };
    const hp = c.P.hp;
    document.getElementById('btn-end').click();
    while (__edp.busy) await new Promise(r => setTimeout(r, 20));
    return { lost: hp - c.P.hp, weak: c.P.st.weak, vuln: c.P.st.vuln };
  });
  assert.deepEqual(result, { lost: 12, weak: 1, vuln: 0 });
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('status PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
