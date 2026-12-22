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
  // Les malus de début de combat se cumulent, quel que soit l'ordre des sources
  const stacks = await page.evaluate(() => {
    __edp.run.patron = 'anubis'; __edp.run.relics.push('canope', 'accord', 'lyre');
    __edp.debugCombat(['harpie']);
    const { poison, weak } = __edp.C.enemies[0].st;
    return { poison, weak };
  });
  assert.deepEqual(stacks, { poison: 4, weak: 3 });
  // Mi-vie franchie pendant le tour ennemi : l'action annoncée est jouée, puis la 1re action de phase est annoncée
  for (const cause of ['poison', 'thorns']) {
    const phase = await page.evaluate(async cause => {
      __edp.run.patron = null; __edp.run.relics = [];
      __edp.debugCombat(['apophis'], 5, 'boss');
      const c = __edp.C, e = c.enemies[0];
      e.hp = Math.floor(e.maxHp / 2) + 1; e.block = 0; e.st = cause === 'poison' ? { poison: 5 } : {};
      e.intent = { n: 'Test', a: 8 };
      c.P.block = 0; c.P.st = cause === 'thorns' ? { thorns: 5 } : {};
      const hp = c.P.hp;
      document.getElementById('btn-end').click();
      while (__edp.busy) await new Promise(r => setTimeout(r, 20));
      return { lost: hp - c.P.hp, phase: e.phase, str: e.st.str || 0, next: e.intent.n };
    }, cause);
    assert.deepEqual(phase, { lost: 8, phase: true, str: 0, next: 'Éclipse profonde' }, cause);
  }
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('status PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
