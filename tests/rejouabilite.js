'use strict';
// Rejouabilité : montée en puissance + Ascension, acte 2 (Yama), Défi du jour à graine, vieilles sauvegardes.
// node tests/rejouabilite.js
const { openGame } = require('./helpers');
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const meta = p => p.evaluate(() => JSON.parse(localStorage.getItem('edp-meta-v1')));

async function open(extra = {}, raw = false) {
  const g = await openGame({ width: 1280, height: 800 }, {}, { hash: '#debug' });
  await g.page.evaluate(([x, raw]) => localStorage.setItem('edp-meta-v1', JSON.stringify(raw ? x : { earned: 100, book: BOOK.map(p => p.id), speed: 'instant', ...x })), [extra, raw]);
  await g.page.reload(); await g.page.waitForTimeout(200);
  await g.page.evaluate(() => { __edp.fast = true; });
  return g;
}

(async () => {
  // 1. Intention affichée = dégâts subis (Asura, 2 × 6, étage 6, Ascension 0 et 4)
  for (const asc of [0, 4]) {
    const g = await open(), p = g.page;
    const r = await p.evaluate(async asc => {
      __edp.screen('map'); __edp.run.floor = 6; __edp.run.asc = asc;
      __edp.debugCombat(['asura'], 5);
      const shown = document.querySelector('.foe .intent .i-atk').textContent;
      const C = __edp.C; C.P.block = 0; __edp.run.hp = __edp.run.maxHp = 500;
      const before = __edp.run.hp;
      document.getElementById('btn-end').click();
      await new Promise(r => setTimeout(r, 0));
      while (__edp.busy) await new Promise(r => setTimeout(r, 10));
      return { shown, lost: before - __edp.run.hp + C.P.block, hp: C.enemies[0].maxHp };
    }, asc);
    const m = r.shown.match(/(\d+)\s*×\s*(\d+)/);
    check(m && +m[1] > 0 && +m[1] * +m[2] === r.lost, `(1) asc ${asc} : intention « ${r.shown} » mais ${r.lost} dégâts subis`);
    check(m && +m[1] === Math.round(2 * (1 + 4 * 0.1) * (asc >= 4 ? 1.1 : 1)), `(1) asc ${asc} : dégâts par coup ${m && m[1]} inattendus`);
    check(r.hp >= Math.round(62 * 1.2 * (asc ? 1.2 : 1)), `(1) asc ${asc} : PV d'élite non mis à l'échelle (${r.hp})`);
    check(!g.errors.length, `(1) erreurs : ` + g.errors.join(' | '));
    await g.browser.close();
  }

  // 2. Transition acte 1 → 2 : soin et relique une fois, HUD /16
  {
    const g = await open(), p = g.page;
    const before = await p.evaluate(() => { __edp.screen('map'); __edp.run.hp = 10; return { relics: __edp.run.relics.length, max: __edp.run.maxHp }; });
    await p.evaluate(() => __edp.screen('bossWin'));
    const after = await p.evaluate(() => ({ act: __edp.run.act, hp: __edp.run.hp, max: __edp.run.maxHp, relics: __edp.run.relics.length, floors: __edp.run.map.length, got: __edp.run.relics.at(-1) }));
    check(after.act === 1 && after.floors === 7, `(2) acte 2 non lancé : ${JSON.stringify(after)}`);
    // Soin appliqué avant la relique tirée au hasard : Pomme d'or (+10 PV) et Ambroisie (PV au max) modifient ensuite les PV
    const healed = 10 + Math.floor(before.max * 0.5), want = { pomme: healed + 10, ambroisie: after.max }[after.got] ?? healed;
    check(after.hp === want, `(2) soin de fin d'acte : ${after.hp} PV (attendu ${want}, relique ${after.got})`);
    check(after.relics === before.relics + 1, '(2) relique de fin d\'acte absente');
    const nextBoss = await p.evaluate(() => ENEMIES[__edp.run.boss].name);
    check((await p.textContent('.msg')).includes(nextBoss), '(2) message de transition sans le boss de l\'acte 2');
    await p.click('#ok');
    check(/Étage\s*9\s*\/\s*21/.test(await p.textContent('.hud-c')), '(2) HUD : ' + await p.textContent('.hud-c'));
    check(await p.evaluate(() => __edp.run.relics.length) === before.relics + 1 && await p.evaluate(() => __edp.run.act) === 1, '(2) transition rejouée');
    check(!g.errors.length, '(2) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  // 3. Victoire sur Yama : écran de fin, Ascension 1 débloquée, une seule victoire comptée
  {
    const g = await open(), p = g.page;
    await p.evaluate(() => { __edp.yama(10); __edp.screen('bossWin'); __edp.debugCombat(['chronos'], 10); const y = __edp.C.enemies[0]; y.hp = 1; y.block = 0; });
    const boss = await p.evaluate(() => __edp.C.kind === 'boss' && ENEMIES[__edp.C.enemies[0].id].boss && ENEMIES[__edp.C.enemies[0].id].name.split(',')[0]);
    check(!!boss, '(3) boss final non lancé');
    await p.evaluate(() => document.querySelector('.hand .card[data-uid="' + __edp.C.hand.find(c => c.id === 'frappe').uid + '"]').click());
    await p.waitForSelector('.end.won', { timeout: 3000 });
    check((await p.textContent('.end')).includes(boss + ', le gardien du dernier acte, est tombé'), '(3) texte de victoire sur le boss final absent');
    const m = await meta(p);
    check(m.asc.hoplite === 1 && m.wins === 1, `(3) méta après victoire : ${JSON.stringify({ asc: m.asc, wins: m.wins })}`);
    await p.click('#again');
    check(!!(await p.$('.asc-pick #asc-plus:not([disabled])')), '(3) sélecteur d\'Ascension absent sur le titre');
    await p.click('#asc-plus');
    check((await p.textContent('.asc-info')).includes('Élites robustes'), '(3) effets d\'Ascension 1 non affichés');
    await p.click('.char[data-id=hoplite]');
    check(await p.evaluate(() => __edp.run.asc) === 1 && (await p.textContent('.hud-c')).includes('Asc. 1'), '(3) Ascension non appliquée ou absente du HUD');
    check(!g.errors.length, '(3) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  // 4. Défi du jour : même graine ⇒ même carte et mêmes récompenses ; partie normale aléatoire ; record mémorisé
  {
    const g = await open(), p = g.page;
    const snap = () => p.evaluate(() => {
      const map = JSON.stringify(__edp.run.map.map(f => f.map(n => n.type + n.next.join(''))));
      __edp.screen('reward');
      return { char: __edp.run.char, daily: __edp.run.daily, map, reward: document.querySelector('.reward').textContent.replace(/\s+/g, ' ') };
    });
    const day = async () => { await p.reload(); await p.waitForTimeout(150); await p.click('#btn-daily'); return snap(); };
    const a = await day(), b = await day();
    check(!!a.daily && a.char === b.char && a.map === b.map, '(4) même graine, cartes différentes');
    check(a.reward === b.reward, `(4) même graine, récompenses différentes :\n  ${a.reward}\n  ${b.reward}`);
    await p.reload(); await p.waitForTimeout(150); await p.click('.char[data-id=hoplite]');
    const n1 = await p.evaluate(() => JSON.stringify(__edp.run.map.map(f => f.map(n => n.type + n.next.join('')))));
    await p.reload(); await p.waitForTimeout(150); await p.click('.char[data-id=hoplite]');
    const n2 = await p.evaluate(() => JSON.stringify(__edp.run.map.map(f => f.map(n => n.type + n.next.join('')))));
    check(n1 !== n2 && n1 !== a.map, '(4) partie normale non aléatoire');
    // Défaite en défi : record du jour
    await p.reload(); await p.waitForTimeout(150); await p.click('#btn-daily');
    await p.evaluate(() => { __edp.debugCombat(['satyre'], 10); __edp.run.hp = 0; document.querySelector('.hand .card:not(.nope)').click(); });
    await p.waitForSelector('.screen.end', { timeout: 3000 });
    const m = await meta(p);
    check(m.daily && m.daily.date === a.daily && m.daily.won === false && m.daily.floor >= 0, '(4) record du jour non mémorisé : ' + JSON.stringify(m.daily));
    await p.click('#again');
    check((await p.textContent('.daily')).includes('Record'), '(4) record du jour non affiché');
    check(!g.errors.length, '(4) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  // 4b. Éclats en fin de partie : mort étage 5 avec 1 élite = 5 ; mort étage 1 = au moins 1
  for (const [floor, elites, want] of [[4, 1, 5], [0, 0, 1]]) {
    const g = await open(), p = g.page;
    await p.evaluate(([f, el]) => { __edp.screen('map'); __edp.run.floor = f; __edp.run.elites = el; __edp.debugCombat(['satyre'], 10); __edp.run.hp = 0; document.querySelector('.hand .card:not(.nope)').click(); }, [floor, elites]);
    await p.waitForSelector('.screen.end', { timeout: 3000 });
    const got = (await meta(p)).shards;
    check(got === want, `(4b) mort étage ${floor + 1} avec ${elites} élite(s) : ${got} Éclats au lieu de ${want}`);
    const txt = await p.textContent('.screen.end');
    check(txt.includes(`+${got} Éclats`) && txt.includes(`étage ${floor + 1} sur 21`), `(4b) écran de fin incohérent : ${txt.replace(/\s+/g, ' ').slice(0, 160)}`);
    check(!g.errors.length, '(4b) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  // 4c. Victoire au Défi du jour : victoire et Éclats comptés, aucune Ascension débloquée
  {
    const g = await open(), p = g.page;
    await p.click('#btn-daily');
    const hero = await p.evaluate(() => { __edp.fast = true; __edp.yama(10); __edp.screen('bossWin'); __edp.debugCombat(['chronos'], 10); const y = __edp.C.enemies[0]; y.hp = 1; y.block = 0; return __edp.run.char; });
    // Héros du jour quelconque : 1re attaque ciblée de la main (tous les decks n'ont pas « frappe »)
    await p.evaluate(() => document.querySelector('.hand .card[data-uid="' + __edp.C.hand.find(c => CARDS[c.id].type === 'attaque' && CARDS[c.id].target === 'enemy').uid + '"]').click());
    await p.waitForSelector('.screen.end.won', { timeout: 3000 });
    const m = await meta(p);
    check(m.wins === 1 && m.shards > 0 && m.asc[hero] === 0, `(4c) défi gagné : ${JSON.stringify({ wins: m.wins, shards: m.shards, asc: m.asc })}`);
    check(!(await p.textContent('.screen.end')).includes('Ascension 1 débloquée'), '(4c) message d\'Ascension après un défi');
    await p.click('#again');
    check(!(await p.$('.asc-pick')), '(4c) sélecteur d\'Ascension affiché sans niveau débloqué');
    check(!g.errors.length, '(4c) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  // 5. Vieilles sauvegardes (sans asc/speed/défi) et valeurs corrompues
  {
    const g = await open({ shards: 5, earned: 10, runs: 2, wins: 0, bless: {} }, true), p = g.page;
    check(!!(await p.$('.title #btn-daily')) && !(await p.$('.asc-pick')), '(5) vieille méta : titre incorrect');
    await p.click('.char[data-id=hoplite]');
    check(await p.evaluate(() => __edp.run.asc === 0 && __edp.run.potions.length === 1), '(5) vieille méta : partie mal lancée');
    await p.evaluate(() => localStorage.setItem('edp-meta-v1', JSON.stringify({ earned: 100, asc: { hoplite: 'x', moine: 99, pirate: 3 }, speed: 7, daily: { date: '<b>', floor: 'z' } })));
    await p.reload(); await p.waitForTimeout(200);
    for (let k = 0; k < 12; k++) if (await p.$('#asc-plus:not([disabled])')) await p.click('#asc-plus');
    check((await p.textContent('.asc-info')).includes('Ascension 10'), '(5) Ascension corrompue non bornée à 10');
    check(!(await p.textContent('.daily')).includes('Record'), '(5) record corrompu affiché');
    check(!g.errors.length, '(5) erreurs : ' + g.errors.join(' | '));
    await g.browser.close();
  }

  if (fails.length) { console.log('ÉCHEC rejouabilite :\n- ' + fails.join('\n- ')); process.exit(1); }
  console.log('OK rejouabilite : scaling + Ascension, acte 2 et boss final, Défi du jour à graine, vieilles sauvegardes');
})();
