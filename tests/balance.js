'use strict';
// Simulation indicative du parcours, avec une politique de jeu simple.
const { openGame } = require('./helpers');
(async () => {
  const { browser, page, errors } = await openGame(undefined, undefined, { hash: '#debug' });
  try {
    await page.evaluate(() => {
      localStorage.setItem('edp-meta-v1', JSON.stringify({ earned: 100, speed: 'instant', book: BOOK.map(p => p.id) }));
    });
    await page.reload();
    const rounds = Math.max(1, Number(process.argv[2]) || 1);
    const results = await page.evaluate(async rounds => {
      __edp.fast = true;
      const results = [], wait = ms => new Promise(r => setTimeout(r, ms));
      for (let round = 0; round < rounds; round++) for (const hero of Object.keys(CHARACTERS)) {
        document.querySelector(`.char[data-id="${hero}"]`).click();
        let steps = 0;
        while (!document.querySelector('.screen.end') && steps++ < 25000) {
          const q = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
          if (q('.book')) q('#book-ok').click();
          else if (q('.modal')) (q('.modal .pickable') || q('#m-close')).click();
          else if (q('.map-screen')) q('.mnode.can').click();
          else if (q('.combat') && !__edp.busy && !__edp.C.over) {
            if (__edp.C.sel) q('.foe.targetable:not(.dead)')?.click();
            else {
              const cards = all('.hand .card:not(.nope)');
              const incoming = __edp.C.enemies.filter(e => e.hp > 0).reduce((n, e) => n + (e.intent.a || 0) * (e.intent.h || 1), 0);
              const defend = incoming > __edp.C.P.block + 4;
              const preferred = cards.find(c => c.classList.contains(defend ? 'compétence' : 'attaque'));
              if (preferred || cards.length) (preferred || cards[0]).click();
              else q('#btn-end').click();
            }
          } else if (q('.reward')) (q('.choices .card') || q('#skip')).click();
          else if (q('.rest')) (q('#r-heal') || q('#r-up')).click();
          else if (q('.shop')) q('#s-leave').click();
          else if (q('.pact-screen')) q('#p-leave').click();
          else if (q('.event')) all('.event .choice:not(:disabled)').at(-1).click();
          else if (q('.msg')) q('#ok').click();
          await wait(20);
        }
        const end = document.querySelector('.screen.end');
        if (!end) throw new Error('Simulation bloquée : ' + hero);
        results.push({ hero, won: end.classList.contains('won'), stats: end.querySelector('.stats').innerText });
        document.querySelector('#again').click();
      }
      return results;
    }, rounds);
    console.log(JSON.stringify(results, null, 2));
    if (errors.length) throw new Error(errors.join(' | '));
  } finally { await browser.close(); } // sinon une erreur laisse node figé
})().catch(e => { console.error(e); process.exitCode = 1; });
