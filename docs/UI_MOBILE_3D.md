# Interface de jeu : mobile d'abord, et piste 3D

Ticket #181. Deux sujets : ce qui est fait (moins de défilement), et ce qui est seulement cadré (animation 3D).

## Fait : un écran d'accueil par panneaux

- Sous le compagnon, les soins, missions, promenades, dressage et absences (vacances, garderie) ne sont plus empilés : ce sont **cinq panneaux**, un seul à la fois (`web/src/routes/+page.svelte`, barre `home.tab.*`).
- On change de panneau en **touchant l'onglet** ou en **glissant** latéralement (geste franc et surtout horizontal : un défilement vertical ne change rien).
- Sur téléphone, la barre d'onglets reste collée en haut et la scène du compagnon est limitée à 45 % de la hauteur de l'écran : le compagnon et les actions tiennent ensemble, sans longue page à descendre.
- Ni la logique de jeu ni l'API ne changent.

## À faire plus tard : animer le compagnon avec three.js

Pas commencé. Pistes pour le cadrage :

1. **Périmètre** : remplacer `PetSprite` (SVG) par une scène 3D, avec les mêmes propriétés (espèce, stade, forme, couleur, traits, humeur) pour ne rien changer ailleurs.
2. **Poids** : three.js pèse environ 150 ko compressés. Le charger à la demande (`import()`), garder le SVG comme repli (appareil lent, `prefers-reduced-motion`, échec de WebGL).
3. **Contenu** : 7 espèces × 6 stades × 3 formes à modéliser. Commencer par un modèle paramétrique (sphères et capsules, couleur et motifs en shader) plutôt que des fichiers glTF à produire à la main.
4. **Interactions** : caresser en glissant sur le modèle, suivre le doigt du regard, réactions aux actions (manger, jouer). Les événements du moteur (`PetEvent`) servent de déclencheurs.
5. **Tests** : le rendu n'est pas testable en unitaire ; garder l'état d'animation (fonction pure de l'humeur et des événements) séparé du rendu pour le tester.
