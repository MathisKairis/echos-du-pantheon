'use strict';
/*
 * Le Grimoire du Panthéon — pages du livre tutoriel.
 * art : ids de sprites (assets/sprites/<id>.png) ; trigger : moment où la page s'ouvre toute seule.
 * html : texte simple (<b>, <br>, <i>) ; les mots-clés sont colorés par kw().
 */
const BOOK = [
  { id: 'quete', title: 'Ta quête', art: ['enemy_apophis'], trigger: 'map',
    html: "Traverse les <b>8 étages</b> du Panthéon et vaincs <b>Apophis</b> ou l'<b>Hydre de Lerne</b>. Les Enfers t'attendent ensuite sur <b>6 étages</b>, avec <b>Yama</b> ou le <b>Spectre de Naraka</b> comme gardien. Enfin, gravis les <b>4 étages</b> des cieux pour affronter <b>Chronos</b>.<br>Si tes PV tombent à 0, tu recommences en conservant tes Éclats divins." },
  { id: 'chemin', title: 'Le chemin', art: ['scene_autel', 'npc_marchand', 'scene_tresor'], trigger: 'map',
    html: "Choisis ta route vers le haut : tu ne peux aller que vers les cases <b>reliées</b> à la tienne.<br>⚔ Combat, ☠ Élite (plus dur, relique garantie), 🔥 Autel (repos), ⚖ Marchand, ? Oracle, ◈ Trésor, ☾ Pacte, ♛ Boss." },
  { id: 'cartes', title: 'Jouer des cartes', art: ['card_frappe'], trigger: 'combat',
    html: "Chaque tour, tu as <b>3 énergie</b> et tu pioches jusqu'à avoir <b>5 cartes</b> en main.<br>Les cartes que tu ne joues pas <b>restent dans ta main</b> pour le tour suivant (10 cartes maximum) : garde celles qui seront utiles plus tard.<br>Le cercle doré en haut à gauche d'une carte indique son coût en énergie. Clique sur une carte pour la jouer (ou touche 1 à 9).<br>Quand tu as fini, clique sur <b>Fin du tour</b> (ou touche E). Survole tout pour avoir une explication.<br>Certaines cartes <b>fusionnent</b> : glisse-en une sur une autre pour voir (1 énergie) !" },
  { id: 'ennemi', title: "Lire l'ennemi", art: ['enemy_harpie'], trigger: 'combat',
    html: "La bulle au-dessus de l'ennemi annonce ce qu'il va faire à son tour.<br>⚔ 8 = il t'attaque pour 8 dégâts (⚔ 8 ×2 = deux coups de 8). 🛡 = il gagne de l'armure, ▲ = il se renforce, ✖ = il t'affaiblit, ♥ = il se soigne.<br>Prépare ta défense en conséquence !" },
  { id: 'armure', title: "L'armure", art: ['card_parade'], trigger: 'combat',
    html: "L'<b>armure</b> (🛡) absorbe les dégâts avant tes PV.<br>Par exemple, 5 armure et une attaque de 8 : tu perds seulement 3 PV.<br>Attention : ton armure <b>disparaît au début de ton prochain tour</b>. Utilise-la quand l'ennemi va frapper." },
  { id: 'effets', title: 'Les effets', art: ['card_cobra'], trigger: 'status',
    html: "Les petites pastilles sous un personnage sont des effets.<br><b>Force</b> : +dégâts à chaque coup. <b>Faiblesse</b> : 25% de dégâts en moins. <b>Vulnérable</b> : 50% de dégâts en plus subis. Ils baissent de 1 par tour.<br><b>Malédiction</b> : perd X PV au début de son tour, puis baisse de 1. L'armure ne la bloque pas.<br><b>Sérénité</b> : X armure en fin de tour, puis baisse de 1." },
  { id: 'recompense', title: 'Après le combat', art: ['card_frappe', 'card_meditation'], trigger: 'reward',
    html: "Tu gagnes de l'<b>or</b> et tu choisis <b>1 carte sur 3</b>... ou aucune.<br>Passer est souvent malin : plus ton paquet est petit, plus tu retrouves souvent tes meilleures cartes." },
  { id: 'autel', title: "L'autel", art: ['scene_autel'], trigger: 'rest',
    html: "Un autel te laisse choisir <b>une seule</b> chose :<br>🔥 te soigner de <b>30% de tes PV max</b>, ou améliorer une carte de ton paquet pour la rendre plus forte.<br>Pas bien sûr ? Soigne-toi si tu es blessé, sinon améliore." },
  { id: 'marchand', title: 'Le marchand', art: ['npc_marchand'], trigger: 'shop',
    html: "Ici tu dépenses ton <b>or</b> : cartes, reliques, potions.<br>Avec certaines paires de reliques, le marchand propose une <b>fusion</b> contre de l'or. Les deux reliques sont consommées.<br>Tu peux aussi <b>retirer une carte</b> de ton paquet contre de l'or. Tu n'es pas obligé d'acheter quoi que ce soit." },
  { id: 'oracle', title: "L'oracle", art: ['event_puits'], trigger: 'event',
    html: "Une rencontre étrange : lis la situation, puis <b>choisis</b> ce que tu fais.<br>Certains choix coûtent des PV ou de l'or mais rapportent gros. D'autres sont sans risque. À toi de voir !" },
  { id: 'tresors', title: 'Reliques et potions', art: ['relic_ankh', 'potion_nectar'], trigger: 'loot',
    html: "Une <b>relique</b> te donne un bonus passif permanent pour toute la partie (icônes en haut à droite).<br>Une <b>potion</b> s'utilise une seule fois : tu en portes <b>3</b> (plus avec certaines reliques), clique dessus dans la barre du haut.<br>Le Nectar peut même servir hors combat." },
  { id: 'eclats', title: 'Mort et Éclats divins', art: ['hero_hoplite', 'relic_horus'], trigger: 'end',
    html: "Mourir n'est pas la fin : tu gagnes des <b>Éclats divins</b> selon ta progression (étages atteints, +2 par élite vaincu, +10 si tu gagnes).<br>Dépense-les sur l'écran titre pour acheter des <b>Bénédictions</b> et débloquer des héros : la Prêtresse dès <b>8 Éclats gagnés au total</b>, puis le Moine dès <b>18</b>, le Samouraï dès <b>30</b> et le Berserker dès <b>45</b>. Les dépenser ne change pas ce total." }
];
