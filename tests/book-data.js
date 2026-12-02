'use strict';
// Vérifie src/book.js : node tests/book-data.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = vm.createContext({});
for (const f of ['src/data.js', 'src/book.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const BOOK = vm.runInContext('BOOK', ctx);
const errs = [];
const ids = 'quete chemin cartes ennemi armure effets recompense autel marchand oracle tresors eclats'.split(' ');
const trig = 'map map combat combat combat status reward rest shop event loot end'.split(' ');
if (BOOK.length !== 12) errs.push('length ' + BOOK.length);
BOOK.forEach((p, i) => {
  if (p.id !== ids[i]) errs.push(`page ${i}: id ${p.id} != ${ids[i]}`);
  if (p.trigger !== trig[i]) errs.push(`${p.id}: trigger ${p.trigger}`);
  if (!p.title || !p.html || !p.art.length) errs.push(`${p.id}: champ vide`);
  p.art.forEach(a => { if (!fs.existsSync(path.join(root, 'assets/sprites', a + '.png'))) errs.push(`${p.id}: sprite manquant ${a}`); });
});
if (new Set(BOOK.map(p => p.id)).size !== BOOK.length) errs.push('ids dupliqués');
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log('book-data OK (' + BOOK.length + ' pages)');
