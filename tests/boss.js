'use strict';
// Boss tiré au hasard par acte (ACTS[i].boss : id ou tableau d'ids), stable pendant l'acte, à graine en Défi du jour.
// node tests/boss.js
const { openGame } = require('./helpers');
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const POOL = ['apophis', 'yama']; // boss existants : le test ne dépend pas des futurs hydre / spectre

// Recharge la page puis remplace le boss de l'acte I par un tableau (ACTS est global, data.js n'est pas modifié)
async function fresh(p) {
  await p.reload(); await p.waitForTimeout(150);
  await p.evaluate(pool => { __edp.fast = true; ACTS[0].boss = pool; }, POOL);
}

(async () => {
  const g = await openGame({ width: 1280, height: 800 }, {}, { hash: '#debug' }), p = g.page;
  await p.evaluate(() => localStorage.setItem('edp-meta-v1', JSON.stringify({ earned: 100, book: BOOK.map(p => p.id), speed: 'instant' })));

  // 1. Le boss tiré fait partie du tableau, reste le même pendant l'acte et est celui qu'on affronte
  {
    await fresh(p);
    await p.click('.char[data-id=hoplite]');
    const r = await p.evaluate(() => {
      const b0 = __edp.run.boss, tip = document.querySelector('.mnode.t-boss').getAttribute('data-tip') || '';
      __edp.screen('reward'); __edp.screen('shop'); __edp.screen('map'); // consomme du hasard
      const b1 = __edp.run.boss, run = __edp.run, F = ACTS[0].floors;
      run.floor = F - 1; run.node = run.map[F - 1][0];
      __edp.screen('map');
      document.querySelector('.mnode.can').click();
      return { b0, b1, tip, fought: __edp.C && __edp.C.enemies.map(e => e.id), kind: __edp.C && __edp.C.kind };
    });
    check(POOL.includes(r.b0), `(1) boss tiré hors du tableau : ${r.b0}`);
    check(r.b0 === r.b1, `(1) boss changé pendant l'acte : ${r.b0} puis ${r.b1}`);
    check(r.kind === 'boss' && r.fought.length === 1 && r.fought[0] === r.b0, `(1) mauvais boss affronté : ${JSON.stringify(r)}`);
    const name = await p.evaluate(b => ENEMIES[b].name, r.b0);
    check(r.tip.includes(name.split(',')[0]), `(1) nom du boss absent de la carte : « ${r.tip} »`);
  }

  // 2. Les deux boss du tableau sortent sur plusieurs parties normales
  {
    const bosses = new Set();
    for (let i = 0; i < 30 && bosses.size < POOL.length; i++) {
      await fresh(p); await p.click('.char[data-id=hoplite]');
      bosses.add(await p.evaluate(() => __edp.run.boss));
    }
    check(POOL.every(b => bosses.has(b)), `(2) tirage jamais varié : ${[...bosses]}`);
  }

  // 3. Défi du jour : même graine, même boss (acte I, et acte II après la transition)
  {
    const day = async () => {
      await fresh(p);
      await p.evaluate(pool => { ACTS[1].boss = pool; }, POOL);
      await p.click('#btn-daily');
      const a1 = await p.evaluate(() => __edp.run.boss);
      await p.evaluate(() => __edp.screen('bossWin'));
      return [a1, await p.evaluate(() => ({ act: __edp.run.act, boss: __edp.run.boss }))];
    };
    const [a1, a2] = await day(), [b1, b2] = await day();
    check(POOL.includes(a1) && a1 === b1, `(3) acte I : boss du jour différents (${a1} / ${b1})`);
    check(a2.act === 1 && POOL.includes(a2.boss) && a2.boss === b2.boss, `(3) acte II : boss du jour différents (${JSON.stringify(a2)} / ${JSON.stringify(b2)})`);
    check((await p.textContent('.msg')).includes((await p.evaluate(b => ENEMIES[b].name, b2.boss)).split(',')[0]), '(3) message de transition sans le boss tiré');
  }

  // 5. Vrais combats de 2 tours contre les nouveaux boss : intentions affichées, aucune erreur
  for (const id of ['hydre', 'spectre']) {
    await p.reload(); await p.waitForTimeout(150);
    const before = g.errors.length;
    await p.evaluate(id => { __edp.fast = true; __edp.debugCombat([id], 5); __edp.run.hp = __edp.run.maxHp = 999; }, id);
    for (let t = 1; t <= 2; t++) {
      const r = await p.evaluate(() => ({ kind: __edp.C.kind, ids: __edp.C.enemies.map(e => e.id), intents: [...document.querySelectorAll('.foe:not(.dead) .intent')].map(e => e.textContent.trim() || e.innerHTML) }));
      check(r.kind === 'boss' && r.ids.includes(id), `(5) ${id} : combat non lancé ${JSON.stringify(r)}`);
      check(r.intents.length > 0 && r.intents.every(Boolean), `(5) ${id} tour ${t} : intention absente`);
      await p.evaluate(async () => {
        document.getElementById('btn-end').click();
        await new Promise(r => setTimeout(r, 0));
        while (__edp.busy) await new Promise(r => setTimeout(r, 10));
      });
    }
    check(g.errors.length === before, `(5) ${id} : erreurs JS ${g.errors.slice(before).join(' | ')}`);
  }

  // 4. Compatibilité : boss en chaîne (données actuelles)
  {
    await p.reload(); await p.waitForTimeout(150);
    await p.click('.char[data-id=hoplite]');
    const b = await p.evaluate(() => [typeof ACTS[0].boss, ACTS[0].boss, __edp.run.boss]);
    check(b[0] !== 'string' || b[1] === b[2], `(4) boss en chaîne non respecté : ${b}`);
  }

  check(!g.errors.length, 'erreurs : ' + g.errors.join(' | '));
  await g.browser.close();
  if (fails.length) { console.error('ÉCHECS boss :\n- ' + fails.join('\n- ')); process.exit(1); }
  console.log('boss : OK');
})().catch(e => { console.error(e); process.exit(1); });
