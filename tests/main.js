'use strict';
// Main conservée : les cartes non jouées restent en main, on complète jusqu'à 5 au début du tour.
// node tests/main.js
const { openGame } = require('./helpers');
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };

(async () => {
  const g = await openGame({ width: 1280, height: 800 }, {}, { hash: '#debug' }), p = g.page;
  await p.evaluate(() => {
    localStorage.setItem('edp-meta-v1', JSON.stringify({ earned: 100, book: BOOK.map(b => b.id) }));
    __edp.fast = true;
  });
  await p.reload(); await p.waitForTimeout(200);
  await p.evaluate(() => { __edp.fast = true; });
  const uids = () => p.evaluate(() => __edp.C.hand.map(c => c.uid));
  // Fin du tour puis attente du tour suivant ; renvoie le nombre de cartes .deal (éventail) au rendu du nouveau tour
  const endTurn = async () => {
    const t = await p.evaluate(() => __edp.C.turn);
    await p.click('#btn-end');
    await p.waitForFunction(t => __edp.C.turn > t && !__edp.busy, t, { timeout: 10000 });
    return p.$$eval('.hand .card.deal', c => c.map(e => +e.dataset.uid));
  };
  // Ennemi très résistant, joueur invulnérable : le combat ne finit pas pendant le test
  const fight = () => p.evaluate(() => { __edp.debugCombat(['cyclope'], 5); __edp.C.enemies.forEach(e => { e.hp = e.maxHp = 999; }); __edp.run.hp = __edp.C.P.hp = 999; });

  // 1. Aucun coup joué : les 5 mêmes cartes au tour suivant, aucune nouvelle carte en éventail
  await fight();
  const a = await uids();
  check(a.length === 5, '(1) main initiale != 5 : ' + a.length);
  const dealt1 = await endTurn();
  const b = await uids();
  check(JSON.stringify(b) === JSON.stringify(a), '(1) la main a changé sans jouer : ' + a + ' -> ' + b);
  check(dealt1.length === 0, '(1) éventail rejoué sur des cartes gardées : ' + dealt1);

  // 2. 2 cartes jouées : 3 gardées identiques + 2 piochées ; seules les 2 nouvelles s'animent
  for (let i = 0; i < 2; i++) {
    const ok = await p.evaluate(() => {
      const C = __edp.C; C.energy = 99;
      const c = C.hand.find(x => !document.querySelector(`.hand .card[data-uid="${x.uid}"]`)?.classList.contains('nope'));
      document.querySelector(`.hand .card[data-uid="${c.uid}"]`).click();
      if (C.sel) document.querySelector('.foe').click();
      return true;
    });
    await p.waitForFunction(n => __edp.C.hand.length === n && !__edp.busy, 4 - i, { timeout: 5000 }).catch(() => fails.push('(2) carte non jouée'));
  }
  const kept = await uids();
  check(kept.length === 3, '(2) 3 cartes attendues après 2 jouées : ' + kept.length);
  const dealt2 = await endTurn();
  const c = await uids();
  check(c.length === 5, '(2) main != 5 au tour suivant : ' + c.length);
  check(JSON.stringify(c.slice(0, 3)) === JSON.stringify(kept), '(2) les 3 cartes gardées ont changé');
  check(dealt2.length === 2 && dealt2.every(u => !kept.includes(u)), '(2) éventail attendu sur les 2 seules nouvelles cartes : ' + dealt2);

  // 3. Main à 7 : aucune pioche au tour suivant
  await p.evaluate(() => { const C = __edp.C; while (C.hand.length < 7) C.hand.push(C.draw.pop() || C.discard.pop()); });
  const seven = await uids(), draw = await p.evaluate(() => __edp.C.draw.length);
  const dealt3 = await endTurn();
  check(JSON.stringify(await uids()) === JSON.stringify(seven), '(3) la main de 7 a changé');
  check(await p.evaluate(() => __edp.C.draw.length) === draw, '(3) pioche alors que la main avait 7 cartes');
  check(dealt3.length === 0, '(3) éventail sur des cartes gardées');

  check(!g.errors.length, 'erreurs : ' + g.errors.join(' | '));
  await g.browser.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('main PASS');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
