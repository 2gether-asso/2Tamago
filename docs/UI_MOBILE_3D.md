# Interface de jeu : mobile d'abord, et piste 3D

Ticket #181. Deux sujets : ce qui est fait (moins de défilement), et ce qui est seulement cadré (animation 3D).

## Fait : un écran d'accueil par panneaux

- Sous le compagnon, les soins, missions, promenades, dressage et absences (vacances, garderie) ne sont plus empilés : ce sont **cinq panneaux**, un seul à la fois (`web/src/routes/+page.svelte`, barre `home.tab.*`).
- On change de panneau en **touchant l'onglet** ou en **glissant** latéralement (geste franc et surtout horizontal : un défilement vertical ne change rien).
- Sur téléphone, la barre d'onglets reste collée en haut et la scène du compagnon est limitée à 45 % de la hauteur de l'écran : le compagnon et les actions tiennent ensemble, sans longue page à descendre.
- Ni la logique de jeu ni l'API ne changent.

## Fait en essai : le compagnon en 3D (three.js)

Une case « Vue 3D (essai) » sous la scène de l'accueil (préférence gardée sur l'appareil, désactivée par défaut) remplace le dessin SVG par une scène three.js.

- **Chargement à la demande** : `three` est dans son propre fichier, chargé seulement quand la vue 3D est active (`import('three')` dans `Pet3D.svelte`).
- **Repli sur le dessin** : l'option n'est proposée que si WebGL existe et si l'appareil n'a pas demandé moins d'animations (`can3d()`), et un échec de chargement ou de rendu ramène au SVG (`view3d.failed`).
- **Ce qui est dessiné** : un corps rond teinté comme le dessin, à la taille de son âge, avec les parties de son espèce (oreilles du Pyon, nuage du Kumo, carapace du Kame…, `SPECIES_FEATURES`), des yeux qui se ferment pendant le sommeil. Il respire, saute de joie, s'agite pendant un caprice, s'affaisse quand il est triste ou malade (`poseAt`), se tourne vers le pointeur et se laisse caresser au glissement.
- **Testable** : `web/src/lib/pet3d.ts` ne dépend pas de three (tailles, parties, poses : `pet3d.spec.ts`). Le rendu WebGL lui-même n'est pas testé automatiquement.
- **Limites connues** : pas d'accessoires, de motifs (taches, rayures) ni de formes d'évolution ; modèle paramétrique simple, pas de fichiers glTF ; seul le compagnon de l'accueil est en 3D (visites, album et listes gardent le SVG).

## Pistes suivantes

1. Accessoires et motifs de pelage (textures ou shaders), puis les trois formes d'évolution.
2. Réactions aux actions du joueur (manger, jouer) déclenchées par les `PetEvent`.
3. Suivre le doigt du regard, et des modèles plus détaillés si l'essai plaît.
