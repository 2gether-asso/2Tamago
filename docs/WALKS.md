# Promenades : événements, quêtes et carnet

Ticket #190. Tout est dans `shared/core/src/engine/rpg.ts` (table `WALK_EVENTS`, quêtes `QUESTS`) ; les textes sont dans `web/src/lib/i18n/locales/*/rpg.ts` (`rpg.event.<id>`, `rpg.quest.<id>`). Mécanique générale : voir « Fiche de personnage et événements de promenade » dans [GAME_DESIGN.md](GAME_DESIGN.md).

## Ce qui peut arriver

À chaque retour, un événement est tiré parmi ceux qui sont possibles pour le compagnon (stade, zone, étape de quête, statistique). Les poids sont relatifs ; la chance (+10 % par point) favorise les trouvailles.

| Type        | Événements (zone)                                                                                                                                                    |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rien        | flânerie, coin de soleil, papillons (prairie)                                                                                                                        |
| Trouvaille  | caillou brillant, buisson de baies (prairie, forêt), vieille pièce (ado), trésor enfoui (plage, adulte), rond de champignons (forêt), coquillages (plage)            |
| Rencontre   | escargot (prairie), chouette sage (forêt, ado), course de crabes (plage, adulte), marchand ambulant (ado), vieux pêcheur (plage, ado), randonneur perdu (forêt, ado) |
| Mésaventure | flaque de boue, averse, buisson d'épines (forêt), pince de crabe (plage), tronc tombé (forêt), coup de vent (plage) ; l'agilité en atténue les pertes                |
| Quête       | l'ermite (prairie, forêt) et la bouteille à la mer (plage, puis forêt, puis plage)                                                                                   |

## Les quêtes

Une quête est une suite d'événements : chacun demande l'étape atteinte par le précédent. Deux existent, de trois étapes.

- **L'ermite de la forêt** : rencontre (prairie ou forêt, dès l'enfant) → énigme (astuce 2 au moins ; sinon un événement d'échec qui donne de l'expérience d'astuce et permet de réessayer) → remerciements (40 pièces, couronne de fleurs).
- **La bouteille à la mer** : bouteille et carte trouvées sur la **plage** (dès l'enfant) → la carte mène à la **forêt** → le trésor est déterré sur la **plage** (35 pièces, un gâteau, bonheur +12). La quête oblige donc à changer de zone.

`QUEST_STEPS[quête]` donne l'événement qui raconte chaque étape.

## Le carnet de promenades

La fenêtre de résumé de fin de promenade est vite fermée. La page **Promenades** (`/walks`, entrée du menu, lien depuis le résumé et la fiche) garde tout :

- les **quêtes**, avec le récit de chaque étape déjà franchie (rejoué pour toujours depuis `QUEST_STEPS`, même quand le journal les a oubliées) et l'indice de l'étape suivante ;
- le **récit des promenades**, du plus récent au plus ancien, avec la date et la zone. Le journal garde les 40 dernières (`HISTORY_SIZE`).

## Ajouter un événement ou une quête

1. Ajouter l'événement à `WALK_EVENTS` (type, poids, stade, zones, effets). Un test vérifie qu'il est possible quelque part.
2. Pour une quête : l'ajouter à `QUEST_IDS`, `QUESTS` (nombre d'étapes) et `QUEST_STEPS` (un événement par étape, `quest: { id, step }`). Un test vérifie la cohérence.
3. Écrire `rpg.event.<id>` (et `rpg.quest.<id>`, `rpg.quest.<id>.hint`) en français et en anglais : les tests de traduction l'exigent.

## Idées pas encore faites

- Des événements de saison ou de météo (la pluie ouvre des flaques, le soleil des baies).
- Des quêtes qui demandent un objet du sac ou un accessoire porté.
- Des rencontres entre compagnons du village qui font avancer une quête commune.
- Une limite quotidienne de quêtes, si l'équilibre l'exige.
