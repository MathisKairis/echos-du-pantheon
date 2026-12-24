'use strict';
// Contenu des royaumes et des rencontres divines.
const DIVINE = {
  // PV max sacrifiés pour un protecteur : chacun économise environ 2 à 3 PV par combat (simulation, acte I)
  patronCost: 10,
  patrons: {
    athena: { name: 'Athéna', icon: '✧', desc: '+5 armure au début de chaque combat.' },
    anubis: { name: 'Anubis', icon: '☥', desc: 'Applique 2 Malédiction à chaque ennemi au début du combat.' },
    lotus: { name: 'Lotus', icon: '❀', desc: 'Commence chaque combat avec 2 Sérénité.' },
    amaterasu: { name: 'Amaterasu', icon: '☀', desc: '+1 énergie au premier tour de chaque combat.' },
  },
  recipes: [
    { parts: ['trident', 'lyre'], result: 'accord', cost: 40 },
    { parts: ['hermes', 'lotus'], result: 'aurore', cost: 40 },
    { parts: ['scarab', 'plume'], result: 'aile', cost: 40 },
  ],
  achievements: [
    { id: 'premier', name: 'Premier écho', desc: 'Terminer une partie.', test: r => r.floor >= 0 },
    { id: 'gardien', name: 'Gardien déchu', desc: 'Atteindre le royaume céleste.', test: r => r.act >= 2 },
    { id: 'ciel', name: 'Couronne céleste', desc: 'Remporter une partie.', test: (r, won) => won },
    { id: 'elite', name: 'Sans trembler', desc: 'Vaincre trois élites dans une partie.', test: r => r.elites >= 3 },
  ],
};

Object.assign(RELICS, {
  accord: { name: 'Accord de la foudre', icon: '✦', fusion: true, desc: 'Début de combat : +2 Force et 2 Faiblesse aux ennemis.' },
  aurore: { name: 'Aurore du lotus', icon: '☀', fusion: true, desc: 'Début de combat : +2 énergie et 3 armure.' },
  aile: { name: 'Aile solaire', icon: '☥', fusion: true, desc: 'Fin de combat : récupérez 8 PV et gagnez 15 or.' },
});
Object.assign(CARDS, {
  oracle_leg: { name: 'Égide éternelle', cost: 2, type: 'pouvoir', rarity: 'legendaire', pool: 'hoplite', target: 'self', art: 'oracle_leg',
    v: { x: 8 }, vu: { x: 11 }, desc: v => `Début de chaque tour : +${v.x} armure.`, play: (g, v) => g.apply(g.player(), 'bronze', v.x) },
  anubis_leg: { name: 'Sceau des âmes', cost: 2, type: 'pouvoir', rarity: 'legendaire', pool: 'pretresse', target: 'self', art: 'anubis_leg',
    v: { x: 3 }, vu: { x: 4 }, desc: v => `Début de chaque tour : ${v.x} Malédiction à tous les ennemis.`, play: (g, v) => g.apply(g.player(), 'deathbook', v.x) },
  lotus_leg: { name: 'Lotus éternel', cost: 1, type: 'pouvoir', rarity: 'legendaire', pool: 'moine', target: 'self', art: 'lotus_leg',
    v: { x: 2 }, vu: { x: 3 }, desc: v => `Fin de chaque tour : +${v.x} Sérénité.`, play: (g, v) => g.apply(g.player(), 'zen', v.x) },
  soleil_leg: { name: 'Soleil sans fin', cost: 1, type: 'pouvoir', rarity: 'legendaire', pool: 'samourai', target: 'self', art: 'soleil_leg',
    v: { x: 3 }, vu: { x: 4 }, desc: v => `Gagne ${v.x} Force.`, play: (g, v) => g.apply(g.player(), 'str', v.x) },
  ragnarok: { name: 'Ragnarök', cost: 1, type: 'pouvoir', rarity: 'legendaire', pool: 'berserker', target: 'self',
    v: { x: 1, y: 1 }, vu: { x: 2, y: 1 }, desc: v => `Gagne ${v.x} Force. Chaque fois qu'une carte vous coûte des PV : +${v.y} Force.`,
    play: (g, v) => { g.apply(g.player(), 'str', v.x); g.apply(g.player(), 'rage', v.y); } },
});
const LEGENDARY = { hoplite: 'oracle_leg', pretresse: 'anubis_leg', moine: 'lotus_leg', samourai: 'soleil_leg', berserker: 'ragnarok' };
Object.assign(ENEMIES, {
  astrel: { name: 'Astrel des cieux', hp: [38, 44],
    moves: [{ n: 'Rayon astral', a: 10 }, { n: 'Halo', b: 10, s: 1 }, { n: 'Éclats', a: 4, h: 3 }] },
  moire: { name: 'Moire céleste', hp: [40, 46],
    moves: [{ n: 'Fil du destin', vuln: 2 }, { n: 'Coupe du fil', a: 13 }, { n: 'Trame', poison: 3, b: 6 }] },
  archonte: { name: 'Archonte solaire', elite: true, hp: [70, 76],
    moves: [{ n: 'Couronne', s: 2, b: 10 }, { n: 'Fléau solaire', a: 19 }, { n: 'Rafale', a: 7, h: 2 }] },
  chronos: { name: 'Chronos, Maître du ciel', boss: true, hp: [200, 200],
    moves: [{ n: 'Heure suspendue', b: 18, weak: 1 }, { n: 'Cercle solaire', a: 22 }, { n: 'Marée des âges', a: 6, h: 3 }],
    phaseMoves: [{ n: 'Temps brisé', s: 2, vuln: 1 }, { n: 'Éclipse', a: 8, h: 3 }, { n: 'Retour des siècles', heal: 12, b: 10 }] },
});
// Les gardiens existants dévoilent de nouvelles intentions à mi-vie.
ENEMIES.apophis.phaseMoves = [{ n: 'Éclipse profonde', s: 2 }, { n: 'Nuit éternelle', a: 7, h: 3 }];
ENEMIES.hydre.phaseMoves = [{ n: 'Régénération', heal: 12, b: 8 }, { n: 'Souffle des profondeurs', a: 6, h: 4 }];
ENEMIES.yama.phaseMoves = [{ n: 'Jugement dernier', s: 2, weak: 1 }, { n: 'Balance brisée', a: 8, h: 3 }];
ENEMIES.spectre.phaseMoves = [{ n: 'Voile spectral', b: 15, poison: 3 }, { n: 'Hantise éternelle', a: 7, h: 3 }];
ACTS[1].relicAfter = true;
ACTS[1].healAfter = 0.4;
ACTS.push({ name: 'Les cieux de Chronos', floors: 4, boss: ['chronos'], scaleBase: 5, easyUntil: 1,
  healAfter: 0, relicAfter: false, easy: [['astrel'], ['moire'], ['astrel', 'moire']],
  hard: [['astrel', 'moire'], ['astrel', 'astrel'], ['moire', 'moire']], elite: [['archonte'], ['asura'], ['sphinx']] });
EVENTS.push({ id: 'serment', art: 'delphes', title: 'Le serment des Parques',
  text: 'Les Parques tendent un fil doré. Elles offrent une avance contre une dette au prochain combat.',
  choices: [
    { label: 'Accepter le serment (+60 or, prochain ennemi +2 Force)', cond: a => !a.run.omen, do: a => { a.gold(60); a.omen(); } },
    { label: 'Refuser le serment', do: () => {} },
  ] });
