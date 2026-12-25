# 2Tamago : règles du jeu

Toutes les valeurs sont dans [`shared/core/src/engine/rules.ts`](../shared/core/src/engine/rules.ts) (`DEFAULT_RULES`). Ce document en explique le sens. Les durées sont en **heures de jeu**. Avec `GAME_TIME_SCALE=1`, une heure de jeu dure une heure réelle ; avec `60`, une journée de jeu dure 24 minutes.

## Simulation

- Le compagnon est simulé **par pas de 5 minutes de jeu**, alignés sur une grille absolue. Le résultat est donc le même qu'on simule en une fois ou en plusieurs appels, ce qui permet au navigateur de prédire l'état sans interroger le serveur.
- Rien ne tourne en tâche de fond : l'état est rattrapé quand quelqu'un le consulte (le propriétaire, un visiteur, une action).
- La simulation est déterministe et n'utilise pas de hasard. Le hasard (objets trouvés en promenade, graine des traits du compagnon) est tiré côté serveur, hors du moteur.

## Stades

| Stade  | Durée        | Particularités                                       |
| ------ | ------------ | ---------------------------------------------------- |
| Œuf    | 6 min        | Pas de besoins                                       |
| Bébé   | 12 h         | Besoins ×1,5. Ni caprices, ni dressage, ni promenade |
| Enfant | 72 h         | Besoins ×1,2                                         |
| Ado    | 96 h         |                                                      |
| Adulte | 360 h (15 j) | Besoins ×0,9                                         |
| Ancien | illimité     | Besoins ×1,1. Peut prendre sa retraite               |

Un compagnon bien soigné vit donc environ 24 jours avant de devenir ancien.

**Un peu de hasard** : chaque compagnon reçoit à la naissance une _longévité_ (`traits.longevity`, tirée comme les autres traits) qui allonge ou raccourcit ses stades enfant, ado et adulte d'au plus ±25 % (`lifespanSpread`, réglable par l'admin ; 0 = tous vieillissent pareil). Le bébé n'est pas touché. Un compagnon sans longévité (créé avant) compte comme moyen.

## Besoins (0 à 100, plus c'est haut, mieux c'est)

| Besoin     | Éveillé (par heure)          | Endormi (par heure)    |
| ---------- | ---------------------------- | ---------------------- |
| Satiété    | −3                           | −1,5                   |
| Bonheur    | −2                           | −0,5                   |
| Énergie    | −5                           | **+12**                |
| Propreté   | −2, et −1,5 par caca présent | −0,5, et −1,5 par caca |
| Discipline | −0,3                         | −0,3                   |

- Il fait un caca toutes les 8 h quand il est éveillé et à la maison (4 au maximum).
- **Poids** : chaque ration ou repas en ajoute, jouer (−1) et se promener (−2) en retirent, et il brûle 0,25 par heure éveillée (`metabolismPerHour`) : nourri normalement, son poids reste stable ; ce sont les friandises et le gavage qui le font grossir. Il est affiché dans l'état, avec l'alerte « trop lourd » au-delà du seuil de surpoids.
- Il s'endort seul quand son énergie tombe à 0 (−10 bonheur) et se réveille quand elle est remontée à 100.
- **Seul la nuit, il se couche** (ticket #240, `aloneBedtimeHours`, 0 pour désactiver) : si personne ne s'est occupé de lui depuis 4 h de jeu et que la nuit de son stade est tombée, un compagnon fatigué (énergie sous 50) ou déjà assoupi éteint sa lumière et dort jusqu'au lever. Celui qui passe tard le trouve endormi et peut le réveiller (il râle).

## Santé, maladie, départ

- **Pression de maladie** : chaque facteur (3 cacas ou plus, propreté < 20, satiété < 10, surpoids > 40, alimentation déséquilibrée) ajoute 1 par heure (0,5 pour le surpoids et pour l'alimentation déséquilibrée). À 4, il tombe malade. Sans facteur, la pression redescend.
- **Malade** : −1 santé/h, guéri par des médicaments (voir « Maladies et soins »).
- **Coup de main des autres joueurs** (ticket #203) : une caresse, une friandise ou un médicament donnés par un visiteur retirent 2 h à la négligence cachée (`neglectHelpHours`), dans la limite de 8 h par jour de jeu et par compagnon (`neglectHelpMaxPerDay`, `relieveNeglect()`). Ça ralentit la négligence sans jamais l'arrêter : un besoin ignoré en ajoute 24 par jour, donc un compagnon abandonné finit par partir, même entouré. Les soins d'un gardien de garderie sont ceux du propriétaire et ne comptent pas comme cela. Aucun changement d'API ni d'écran : les gestes existants (village) suffisent. `neglectHelpHours: 0` désactive l'aide.
- **Rappel de maladie** : s'il est toujours malade 6 h de jeu après être tombé malade (`sickReminderHours`, 0 pour désactiver), le moteur émet une fois par maladie l'événement `sick_long`. Il n'apparaît pas dans le journal du joueur : l'API l'annonce sur Discord (voir DISCORD.md), pour que la communauté, et le joueur s'il y est, pense à le soigner avant la négligence.
- **Affamé** (satiété à 0) : −1,5 santé/h.
- **Bien portant** (pas malade, satiété > 40, bonheur > 30) : +2 santé/h (×1,5 avec une alimentation équilibrée).
- **Négligence cachée** (`neglect`, jamais affichée) : chaque besoin laissé sans réponse au-delà du délai de grâce (faim, tristesse, saleté, maladie, soit une erreur de soin en cours) ajoute 1 par heure ; sans besoin ignoré, la jauge redescend de 2 par heure (`neglectRecoveryPerHour`). À 72 (`neglectLeaveHours`), le compagnon part même s'il lui reste de la santé : c'est ce qui fait qu'un compagnon triste ou sale mais jamais affamé finit aussi par partir, et qu'une série de petits oublis se rattrape par des soins réguliers. `neglectLeaveHours: 0` désactive la jauge. L'événement `departed` porte `cause` (`neglect` ou `health`).
- **Santé à 0** : le compagnon part (statut `gone`), ou reste à 1 PV si `GAME_DEPARTURE=false`. Un bébé totalement délaissé tient environ deux jours (vérifié par les tests).

## Équilibrage : des visites courtes et régulières

Le joueur visé passe 2 à 4 fois par jour quelques minutes. Les tests `shared/core/test/balance.spec.ts` simulent un tel joueur (les mêmes gestes à chaque visite) et vérifient que :

- 4 visites par jour élèvent un compagnon **Rayonnant**, sans erreur de soin ;
- 2 visites par jour, gamelle remplie et un peu de dressage, évitent la forme **Chenapan** ;
- un compagnon jamais dressé ni grondé devient bien Chenapan ;
- **une visite toutes les 24 h** (gamelle remplie) ne laisse ni faim, ni épuisement, ni infection à découvrir (ticket #240), y compris pour un adulte ou un ancien frondeur (lien sous 25).

Une visite par jour suffit à le garder en bonne santé, pas à l'élever au mieux : le bonheur, la discipline et le lien récompensent toujours les visites plus fréquentes. Pour cela, les baisses par heure ont été ralenties (satiété 5,5 → 3, bonheur 3,5 → 2, énergie 6 → 5, propreté 3 → 2), les cacas espacés (4 h → 8 h) et moins salissants (4 → 1,5 par heure), un caprice ignoré coûte un peu moins (5 → 4, car le compagnon, plus longtemps éveillé, en fait davantage en l'absence du joueur) et il se couche seul la nuit quand personne ne passe.

Les réglages de l'équilibrage (fenêtre des caprices, discipline du dressage, gamelle, bain complet, métabolisme, coucher en avance, caresses plafonnées) viennent de ces simulations : avant, aucun caprice n'était attrapé par un joueur en 4 visites, le lien était au maximum dès le 3ᵉ jour et un compagnon nourri normalement prenait 5 de poids par jour jusqu'à l'indigestion.

## Souhaits

Comme les envies des Sims, le compagnon a de temps en temps un **souhait** (`shared/core/src/engine/wishes.ts`) : jouer, une friandise précise (biscuit, fraise ou lait chaud, vendus à la boutique), une promenade, un câlin, apprendre un tour, un vrai repas du sac, un bain ou une félicitation. Il s'affiche dans une bulle au-dessus de lui.

- **Quand** : une demi-heure après l'éclosion (pour faire découvrir le principe), puis 3 h après que le précédent a été exaucé ou s'est évanoui. Jamais pendant qu'il dort, se promène, est malade ou fait un caprice. Un bébé ne souhaite ni promenade ni dressage.
- **Combien de temps** : 4 h de jeu (`WISH.hours`). Passé ce délai, le souhait s'évanouit **sans aucune pénalité** : c'est un bonus, pas une corvée de plus.
- **Exaucé** (par le geste du propriétaire, pas d'un visiteur ni d'un gardien) : bonheur +15, lien +3, et 5 pièces versées par l'API, hors du plafond quotidien du jeu (`WISH.coins`). Le journal le note. Une caresse en temps de recharge n'exauce rien.
- **Personnalité** : le tempérament multiplie les chances de ses souhaits favoris (gourmand : friandises et repas ; câlin : câlins et félicitations ; farceur : jeu et promenade ; propre : bain ; costaud : promenade et dressage ; dormeur : câlins). Jamais deux fois le même souhait de suite.
- **Déterministe** : le souhait est tiré d'une graine dérivée du compagnon et de l'heure (`pickWish`), comme les événements de promenade ; le navigateur le prédit donc comme le serveur. Les dates du souhait sont repoussées pendant les vacances, comme les autres.

## Missions du jour

Trois petites missions par jour et par joueur (`shared/core/src/engine/missions.ts`), à faire en quelques minutes réparties dans la journée, affichées sur l'écran d'accueil.

- **Tirage** : à la première consultation du jour (jour de jeu, fuseau `GAME_TIMEZONE`), le moteur en choisit trois (`pickMissions`) à partir du joueur et du jour, sur trois sujets différents, et seulement ce que le compagnon peut faire à son stade (un bébé ne se promène pas). L'API les garde dans `daily_missions` avec leur progression ; elles ne changent plus de la journée, sauf une visite ou un cadeau non faits quand plus aucun autre joueur n'a de compagnon vivant (voir ci-dessous).
- **Sans personne à visiter** : le cadeau du jour exige les trois missions, donc un joueur seul (ou une petite communauté) ne doit pas se voir imposer une visite ou un cadeau. Le tirage écarte ces missions quand aucun autre compagnon vivant n'existe (`pickMissions(seed, stage, social)`), et si le dernier autre compagnon disparaît dans la journée, `replaceSocialMissions()` remplace les missions sociales non terminées par des missions solo (autre sujet, adaptées au stade, progression à 0 ; une mission déjà payée reste).
- **Missions** : jouer 2 fois, 3 séances de dressage, 5 câlins (une caresse en temps de recharge ne compte pas), un vrai repas du sac, une friandise, une ou deux promenades, exaucer un souhait, caresser ou gâter le compagnon d'un ami au village, envoyer son compagnon au travail.
- **Récompenses** : 10 pièces par mission terminée, versées tout de suite ; les trois terminées ouvrent un **cadeau** (`POST /missions/claim`) : 15 pièces et un objet tiré parmi des friandises et des repas (`MISSION_REWARD`). Un seul cadeau par jour (`already_opened`), pas avant d'avoir tout fini (`missions_not_done`).
- **Comptage** : les services qui agissent (actions, promenades, village, travail) appellent `MissionsService.record()` dans leur propre transaction ; `countMission()` est pure et ne paie une mission qu'une fois.
- **Tests** : les missions dépendent de l'identifiant (aléatoire) du joueur ; les tests e2e n'en tirent aucune (`test/setup-e2e.ts`), sauf `missions.e2e-spec.ts` qui fixe les siennes.

## Surprises : jours à thème, anniversaires, cadeaux

Pour casser la routine (`shared/core/src/engine/surprises.ts`) :

- **Jours à thème** : environ 4 jours sur 10 ont un thème, le même pour tous les joueurs toute la journée de jeu, calculé comme la météo (`dayThemeAt`, rien en base). Un bandeau l'annonce sur l'accueil.

| Thème        | Effet                                                                   |
| ------------ | ----------------------------------------------------------------------- |
| Pique-nique  | Chaque repas (ration simple comprise) : bonheur +5                      |
| Fête         | Les jeux rendent ×1,5 plus heureux                                      |
| Bulles       | Nettoyer : bonheur +10                                                  |
| Entraînement | Les tours progressent ×1,5 plus vite                                    |
| Chance       | Les promenades parties ce jour-là rapportent ×1,4 plus souvent un objet |

- **Anniversaire** : toutes les semaines de vie (7, 14, 21… jours), toute la journée. Le bouton « Fêter son anniversaire » (action `celebrate`, une fois par anniversaire, `not_birthday` sinon) donne bonheur +20 et lien +5 ; l'API ajoute un gâteau et 10 pièces. Le journal le note.
- **Cadeau du compagnon** (comme dans Nintendogs) : une fois par jour de jeu, un compagnon d'au moins le stade enfant, avec un lien d'au moins 50, rapporte quelque chose à son propriétaire (`presentReady`, action `takePresent`, `no_present` sinon). L'API tire le contenu (`rollPresent`) : quelques pièces ou une friandise, parfois une trouvaille de promenade. C'est ce qui donne un sens au lien une fois l'évolution passée.
- **Bonnes nouvelles en notification** : le cadeau prêt et l'anniversaire à fêter sont aussi envoyés en push (`present`, `birthday`), jamais pendant qu'il dort, une fois par épisode comme les autres alertes : le téléphone ne sert pas qu'à rappeler des corvées.

## Deux compagnons

Un joueur a une place pour un compagnon vivant, et peut en ouvrir une seconde avec le **second nid** (400 pièces à la boutique, acheté une fois, jamais échangé), après avoir élevé un compagnon jusqu'à l'âge adulte, maintenant ou par le passé. La règle `secondPetEnabled` (activée par défaut) ferme la vente et la seconde adoption ; les seconds compagnons déjà là restent jouables.

Chaque place garde son dernier compagnon : vivant, ou son adieu jusqu'au prochain œuf, tant que la place peut être reprise. Les deux compagnons vivent chacun leur vie (besoins, maladie, négligence, vacances, pension, retraite). L'application en montre un à la fois, avec un sélecteur et le nombre de besoins de chacun ; les deux ne peuvent pas porter le même nom.

**Par compagnon** (donc doublé avec deux) : trouvailles et pièces des promenades, souhaits, anniversaires, cadeaux, frais (rations, remèdes, docteur, pension), héritages à la retraite, caresses des visiteurs.

**Par joueur** (inchangé) : bonus quotidien, plafond des pièces de jeu et de dressage, emplois (le sien et un seul travail de compagnon par délai, au choix du compagnon), missions du jour (comptées sur les deux, choisies selon le plus grand), sac, améliorations et accessoires (les deux en profitent ou les portent), chambre.

Ce qui se partage :

- **un seul en promenade à la fois** (et deux compagnons d'un même joueur ne se « rencontrent » pas) ;
- un **ancien** n'aide qu'un compagnon à la fois, mais peut en accueillir deux en séjour ;
- **une inscription par joueur et par concours** : on choisit le compagnon ; pour la beauté, elle ne passe pas d'un compagnon vivant à l'autre dans la semaine (les votes suivraient) ;
- la **garderie** se demande compagnon par compagnon ;
- les **notifications** précisent le compagnon concerné.

## Héritage

Quand un ancien prend sa retraite (volontairement : un compagnon qui part, lui, ne laisse rien), il laisse un **œuf en héritage** à son propriétaire : le prochain compagnon adopté en reçoit un bonus, une seule fois. Le bonus dépend de la forme du compagnon retraité (`heirloomOf()`, `shared/core/src/engine/heirloom.ts`) :

| Forme     | Bonus de l'œuf suivant                                   |
| --------- | -------------------------------------------------------- |
| Rayonnant | Un lien déjà fort : +20 (`HEIRLOOM.bond`)                |
| Doux      | Un peu de chaque tour : +20 de progrès (`trickProgress`) |
| Chenapan  | De la chance en promenade : 2 points (`luckXp`)          |

- L'héritage est gardé sur le joueur (`players.heirloom`) jusqu'à la prochaine adoption, qui l'applique à l'œuf (`createPet({ heirloom })`) et l'efface dans la même transaction. Une adoption refusée le garde.
- Le formulaire d'adoption l'annonce (`GET /me` renvoie `heirloom`). L'espèce et la couleur restent au choix du joueur : seul le bonus est transmis.
- Un seul compagnon vivant à la fois : l'héritage en attente est donc toujours celui du dernier retraité.
- **Choisir l'héritage** (ticket #198) : le formulaire d'adoption liste tous les retraités du joueur dont l'héritage n'a pas encore servi (`GET /me` renvoie `heirlooms`, le plus récent d'abord), plus « Aucun héritage ». Le plus récent est choisi par défaut. `POST /pet` accepte `heirloomFrom` (l'id d'un retraité du joueur, ou `null` pour aucun ; absent = l'héritage en attente) ; un autre retraité est refusé (`invalid_heirloom`). Un héritage ne sert qu'une fois : son utilisation est notée dans `interactions` (type `heirloom`), et refuser un héritage le garde pour une adoption suivante.

## Fiche des résidents

Ticket #232. À la Résidence Senior, chaque carte peut déplier la **fiche** du résident : son niveau, ses cinq statistiques et ses tours, tels qu'ils étaient à la retraite. Tous les membres la voient, en lecture seule. Elle ne montre ni les besoins du moment ni les souvenirs de promenade : `GET /village/retired` renvoie seulement `sheet` (`level` et `stats`, calculés par `characterSheet()`) et `tricks`.

## Discuter avec les retraités des autres

Ticket #196. À la Résidence Senior, un membre peut **discuter** avec le retraité de quelqu'un d'autre (`POST /village/:petId/chat`) : le résident raconte un souvenir de sa vie et le visiteur gagne `retiredChatCoins` pièces (3 par défaut, réglable par l'admin). Une discussion par jour et par résident (`already_chatted`), pas avec ses propres retraités (`own_pet`).

- Le moteur choisit seulement l'histoire (`tellTale()`, `shared/core/src/engine/tales.ts`) parmi celles que sa vie permet : son meilleur tour (à partir de 50 de progrès), sa zone de promenade préférée, une quête terminée, sa forme, et toujours un souvenir de jeunesse. L'API tire l'histoire d'une graine dérivée du résident, du visiteur et du jour : la même, puis une autre le lendemain. Le texte est écrit par le site web (`retired.tale_*`), en français et en anglais.
- La discussion est notée dans `interactions` (type `chat`, sans conséquence sur les statistiques de caresses et de cadeaux). Le propriétaire la voit dans son journal.

Ticket #210. Le village, la Résidence Senior, l'aéroport et l'album forment un groupe de **lieux** : une barre de quatre onglets, en haut de chacune de ces pages, permet de passer de l'un à l'autre en un geste. C'est de la navigation pure (web seulement, aucune règle de jeu).

## Soigner les compagnons des autres

Ticket #197. Un visiteur peut donner un médicament de son sac à n'importe quel compagnon malade du village (`POST /village/:petId/rescue`), plus seulement à celui qui est en danger. La règle `visitorMedicineHealthMax` (100 par défaut : tout compagnon malade) fixe la santé au-dessus de laquelle le moteur refuse (`not_critical`) ; 30 rétablit l'ancien comportement. Le propriétaire est prévenu dans son journal. La page de visite signale qu'un compagnon est malade et propose les médicaments du sac ; le médicament est pris dans le sac du visiteur, et une mauvaise maladie n'avance la guérison que d'une fraction (`wrongMedicineDose`), comme pour le propriétaire.

## Repas et alimentation équilibrée

Nourrir ouvre un choix (tickets #50 et #55) :

- **Ration simple** (gratuite) : satiété +20 (`freeMealSatiety`), poids +1. Elle garde le jeu jouable sans objet, mais ne compte pas dans l'équilibre alimentaire.
- **Gamelle** (comme dans Nintendogs) : « Remplir la gamelle » y met 2 rations simples (`bowlCapacity`, **5 pièces la ration**, refusé si elle est pleine : `bowl_full`). Quand il est éveillé, à la maison et que sa satiété passe sous 35 (`bowlHungerSatiety`), il se sert tout seul d'une ration. C'est ce qui permet de partir travailler sans revenir le nourrir à midi : on prévoit au lieu d'être présent. Un gardien peut aussi la remplir.
- **Améliorations de la boutique** (tickets #230 et #240, `shared/core/src/engine/upgrades.ts`) : un équipement s'achète **une fois** (`kind: 'upgrade'`, `already_owned` ensuite), reste à son propriétaire (ni échange ni cadeau : `not_tradeable`) et sert au compagnon actuel comme aux suivants (champ `upgrades` de son état, recopié de l'inventaire à chaque changement, jamais de façon rétroactive). La **grande gamelle** (200 pièces) porte la gamelle à 4 rations (`biggerBowlCapacity`), toujours payées une à une. Le **robot aspirateur** (300 pièces) divise par deux la saleté venue des cacas (`vacuumRobotDirtFactor`) ; il ne les ramasse pas, et la saleté de fond ne change pas.
- **La nourriture de base n'est pas gratuite** (ticket #182) : la ration simple coûte 5 pièces (`rationPrice`), qu'on la donne avec « Nourrir » ou qu'on remplisse la gamelle (une par ration ajoutée). Le paiement est fait par l'API dans la transaction de l'action (`actionCoinCost()` du moteur, `not_enough_coins` si le solde manque, rien n'est débité si le moteur refuse d'abord, par exemple `not_hungry`). Avec le revenu de base de 20 pièces par jour, un compagnon se nourrit sans rien acheter d'autre, mais il faut gérer ses pièces ; un repas du sac reste plus rentable pour la santé. Le gardien en garderie nourrit toujours gratuitement avec la ration simple (c'est un service, payé 2 pièces).
- **Repas du sac** (achetés à la boutique, retirés de l'inventaire) : bol de riz (céréales, 10 pièces, +35), ragoût de légumes (légumes, 14, +30), poisson grillé (protéines, 20, +40), salade de fruits (fruits, 12, +25). Un repas refuse d'être donné à partir de 80 de satiété (`fullSatiety`, erreur `not_hungry`) : c'est la saturation. Seuls les repas se donnent avec « Nourrir » ; les friandises restent un geste à part.
- **Friandises** : comptent aussi dans l'équilibre (par défaut des sucreries ; fraise, mûre et noix de coco sont des fruits, le champignon un légume). Donner une friandise à un compagnon déjà rassasié (satiété ≥ 80) ajoute +2 au poids (`overfeedWeight`).
- **Équilibre** : le moteur garde les 6 derniers repas et friandises (`diet`, `dietWindow`). _Équilibrée_ : au moins 3 groupes sains différents et au plus un tiers de sucreries, la régénération de santé est ×1,5. _Déséquilibrée_ : plus de la moitié de sucreries (à partir de 4 repas), ce qui ajoute un facteur de pression de maladie. Sinon _moyenne_.
- Un gardien nourrit toujours avec la ration simple (il n'a pas accès au sac du propriétaire).

## Effets (caféine et fatigue)

Premier **effet à durée** du jeu (`shared/core/src/engine/effects.ts`, `PetState.effects`) : les actions ne changent pas seulement les jauges, elles peuvent poser un effet avec une **intensité** et une **durée**, affiché en pastille sur l'accueil (« Caféine II »).

- **Café** (10 pièces, énergie +10) : donne Caféine I. **Boisson énergisante** (20 pièces, énergie +25, une friandise sans groupe : elle compte comme sucrerie) : donne directement Caféine II.
- **Cumul** : si le compagnon a déjà de la caféine, une boisson ajoute **un niveau** (plafond `caffeineMaxLevel` = 5) et **remet la durée à zéro** (`caffeineHours` = 4 h).
- **Pendant la caféine** : l'énergie éveillée baisse de 15 % de moins par niveau (`caffeineSavings`).
- **Le contrecoup** : à la fin, un effet **Fatigue** prend le relais. Son niveau est la dette accumulée par les boissons (café 1, boisson énergisante 3 : `caffeine.crash` du catalogue) et dure 2 h par niveau (`fatigueHoursPerLevel`) ; l'énergie baisse alors 25 % plus vite par niveau (`fatigueWaste`). Le café est donc un petit coup de pouce peu pénalisant, la boisson un gros coup de fouet qui se paie. L'événement `crashed` est écrit dans le fil.
- Les vacances mettent les effets en pause comme le reste. Le cadre est volontairement générique : d'autres effets (« joie » après un souhait, « déprime » après un abandon) pourront s'y ajouter.

## Maladies et soins

Chaque maladie a une cause (celle qui pèse le plus au moment de tomber malade, ticket #54) et un remède :

| Maladie     | Cause                                  | Remède                       |
| ----------- | -------------------------------------- | ---------------------------- |
| Infection   | Saleté (cacas, propreté basse)         | Antibiotique (30 pièces)     |
| Indigestion | Surpoids ou alimentation déséquilibrée | Tisane digestive (20 pièces) |
| Faiblesse   | Faim                                   | Vitamines (20 pièces)        |

- Le **bon remède** guérit tout de suite. Un remède d'une autre maladie compte pour 0,5 dose (`wrongMedicineDose`).
- Le **sirop** (15 pièces) soigne toutes les maladies mais compte pour 1 dose : il en faut 2 (`medicineDoses`).
- Les **soins de base** (« Soigner » sans objet, gratuits) comptent pour 0,5 dose (`freeMedicineDose`), soit 4 soins, bonheur −5 chacun, contre −2 avec un remède. C'est le chemin des joueurs sans pièces, et celui des gardiens.
- Un animal tombé malade avant cette mise à jour n'a pas de maladie connue : seuls le sirop et les soins de base le soignent.
- Le **docteur** (ticket #243, bouton « Docteur » sur l'accueil quand le compagnon est malade) guérit toute maladie d'un coup, sans coûter de bonheur, même à un compagnon endormi. La consultation coûte 30 pièces (`consultationPrice`, réglable par l'admin), **remboursées par le pot commun** tant qu'il peut : le joueur ne paie que ce qui manque (`consultationBill()`), sans avance de frais. S'il ne peut pas payer ce reste, la consultation est refusée (`not_enough_coins`) et rien ne change. Le pot ne sert qu'à cela. Comme les autres choix du propriétaire, le gardien de garderie et les visiteurs n'y ont pas accès.

## Coiffures et vêtements sur le compagnon

Ticket #234. Les corps n’ont ni la même hauteur ni la même largeur : la coiffure et les accessoires de tête suivent le sommet du crâne de chaque espèce (`web/src/lib/pet-fit.ts`), la frange s’arrête au-dessus des yeux, les cheveux longs passent derrière le corps, et les vêtements sont découpés selon la silhouette, sous les pattes (la cape dépasse derrière). L’âge met le tout à l’échelle avec le corps. La tenue apparaît aussi sur l’accueil. La vue 3D n’affiche ni coiffure, ni vêtements, ni accessoires.

## Retraite d'un compagnon négligé

La retraite se demande sur la **fiche** du compagnon (`/sheet`, carte « Retraite », réservée aux anciens), avec confirmation ; elle n’est plus dans le panneau Dressage de l’accueil, qui ne sert qu’au dressage (ticket #242). Le bouton pour récupérer une promenade reste sous le nom du compagnon et dans le panneau Promenade.

Ticket #206. Un compagnon est **figé tel quel** à sa retraite. Il est « négligé » à ce moment s'il est malade, si un besoin est resté sans réponse au-delà du délai de grâce, ou si sa satiété, son bonheur, sa propreté ou sa santé est sous 40 (`retireWellbeingMin`) : `isNeglected()` (`shared/core/src/engine/retirement.ts`). Le site web le sait avant de confirmer et affiche alors un avertissement plus ferme (`home.retire_neglected`).

- **Malus** (`applyRetirement()`, `retireNeglectFactor`, 0,5 par défaut) : bonheur, santé, discipline, lien et longévité sont multipliés par ce facteur, et la maladie est effacée : il n'est pas éternellement malade, il garde seulement ces points en moins. L'état `retiredNeglected` le mémorise.
- **Héritage** : l'œuf suivant reçoit seulement ce même facteur du bonus (lien, progrès des tours, chance), et une longévité réduite d'autant (`Heirloom.neglected`).
- **Séjour** : le bonus de bonheur, discipline et lien d'un séjour chez ce retraité est réduit du même facteur. L'API lit `retiredNeglected` de l'hôte et le transmet au moteur (`hostNeglected`, jamais fourni par le client).
- `retireWellbeingMin` et `retireNeglectFactor` sont réglables par l'admin ; 1 pour le facteur supprime le malus.

## Séjour chez un retraité

Confier son compagnon à l'un de ses compagnons retraités (page d'accueil) met le temps en pause comme des vacances, mais pour 24 h au plus (`stayMaxHours`). À la différence des vacances, ce n'est pas une pause vide : si le séjour dure au moins 6 h (`stayBonusMinHours`), l'ancien transmet son calme et le compagnon revient avec bonheur +25, discipline +8 et lien +3 (`stayBonusHappiness`, `stayBonusDiscipline`, `stayBonusBond`, réglables par l'admin). Le journal le dit (`vacation_ended` avec `stay`). Un séjour plus court, ou des vacances, ne donnent rien.

## Week-end à la pension

Ticket #241. Un achat, depuis l'onglet « Absence » de l'accueil, pour passer un week-end sans s'occuper de son compagnon. Le nom évite « garderie », qui désigne déjà le compagnon confié à un membre.

- **Prix et limites** : 250 pièces (`boardingPrice`), 48 h au plus (`boardingHours`), une fois tous les 7 jours à compter du début du séjour précédent (`boardingCooldownHours`, refus `boarding_cooldown`). Ce délai est distinct de celui des vacances : ni l'un ni l'autre ne s'entame.
- **Rien n'est perdu** : c'est la même pause que les vacances (`vacationBoarding`), avec les mêmes refus et les mêmes dates repoussées au retour.
- **Des gains au retour**, proportionnels au temps passé (`boardingGains`, pour le séjour entier) : bonheur +30, satiété +20, énergie +30, propreté +40, santé +10, lien +5 ; les cacas sont nettoyés. La maladie, elle, reste à soigner.
- **Des objets de promenade** : une promenade toutes les 24 h passées à la pension (`boardingWalkHours`), dans la zone la plus lointaine ouverte à son âge (la prairie pour un bébé), qui peut rapporter un objet de cette zone, sans pièces. Un accessoire ou une décoration déjà possédé n'est pas donné deux fois. Le tirage découle du compagnon et du début du séjour (`applyBoarding()`, moteur déterministe) ; le moteur émet un `boarding_find` par objet et l'API le donne au joueur, quelle que soit la requête qui met fin au séjour.
- **Retour anticipé** possible (avec confirmation) : les gains sont partiels, les promenades incomplètes ne comptent pas et les pièces ne sont pas remboursées.

## Un ancien à la maison

Ticket #240 (troisième partie). C'est l'inverse du séjour : un compagnon retraité du joueur **vient** aider avec le compagnon actuel, qui reste jouable. Carte « Un ancien à la maison » dans l'onglet « Soins », visible dès qu'un compagnon a pris sa retraite.

- **Effet** : satiété, bonheur, énergie et propreté (saleté des cacas comprise) baissent moins vite : **40 %** de moins pour un bébé, un enfant ou un ado (`helperYoungRelief`), **15 %** pour un adulte ou un ancien (`helperAdultRelief`). La récupération d'énergie, la discipline, le lien et la croissance ne changent pas.
- Un ancien **parti négligé** à la retraite ne fait qu'une partie du travail (`retireNeglectFactor` : 20 % et 7,5 % par défaut).
- **Un seul à la fois** (`has_helper`), gratuit, sans limite de durée : il reste jusqu'à ce qu'on le raccompagne. Rien n'est rétroactif, l'aide compte à partir de son arrivée ; pendant une pause (vacances, séjour, pension) le temps ne passe de toute façon pas.
- L'API vérifie que l'ancien est bien un retraité du joueur (`invalid_host`) et fournit son nom et son état au moteur (`inviteHelper`, `dismissHelper`) ; le gardien d'une garderie ne peut ni l'inviter ni le renvoyer.

## Libre arbitre des grands

Ticket #240 (dernière partie, `shared/core/src/engine/habits.ts`). Un **adulte** ou un **ancien** dont personne ne s'est occupé depuis **6 h** de jeu (`habitAloneHours`, 0 pour tout désactiver) se débrouille un peu seul, et prend parfois de mauvaises habitudes. Un compagnon bordé, lumière éteinte, n'est pas « seul ». Les soins d'un gardien comptent comme une présence, pas les gestes d'un visiteur.

| Habitude                  | Quand                                                         | Effet                                                                                                                                        |
| ------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Grignotage** (mauvaise) | Il a faim et la gamelle a une ration                          | Il chipote : la ration est perdue, satiété **+12** (`snackSatiety`) au lieu de +20, poids +2 (`snackWeight`), comptée comme un aliment sucré |
| **Veille** (mauvaise)     | Une nuit où il irait se coucher tout seul                     | Il se couche **3 h plus tard** (`lateBedtimeHours`), agité en attendant (bonheur). Le prochain caca attend, comme pendant le sommeil         |
| **Brin de toilette**      | Propreté sous 40 (`selfWashBelow`), une fois par jour au plus | Propreté **+20** (`selfWashGain`) ; les cacas restent                                                                                        |

- **Parfois seulement** : à chaque occasion, la mauvaise habitude l'emporte **2 fois sur 3** (`habitChance`), **1 fois sur 3** (`habitDisciplinedChance`) avec une discipline de 50 ou plus (`habitDiscipline`). Le tirage découle du compagnon et du moment : le moteur reste déterministe.
- **Un ancien à la maison** divise par deux le risque de mauvaise habitude (`habitHelperFactor`) ; parti négligé, il ne le réduit que d'un quart.
- **Garde-fous** : une habitude ne crée jamais de ration ni ne coûte de pièces. Un grignotage ne fait pas passer en surpoids, et n'est compté dans l'alimentation que si une friandise de plus ne suffirait pas à la déséquilibrer (la ration simple n'y compte pas : un compagnon nourri ainsi tomberait sinon malade). La jauge de négligence n'en reçoit rien ; seule la faim arrive un peu plus tôt après un grignotage, lors d'une longue absence.
- La grande gamelle offre plus de rations, donc plus d'occasions de grignoter ; le robot aspirateur rend la toilette plus rare ; vacances, séjour et pension mettent tout en pause. Le compagnon frondeur n'a pas de règle à part : ses bêtises s'ajoutent.
- Le joueur les découvre dans le journal (événement `habit`, `kind` : `snack`, `late`, `wash`).

## Taxe sur la fortune

Ticket #184, pour éviter que les pièces s'accumulent chez quelques joueurs (voir la répartition dans les statistiques de l'admin). Au bonus du jour, un joueur qui détient plus de 500 pièces (`wealthTaxThreshold`) en verse 5 % de l'excédent (`wealthTaxRate`, 0 la désactive), en pièces entières (`wealthTax()` du moteur). Depuis le ticket #229, ces pièces vont dans un **pot commun** (la « sécu », table `common_pot`), crédité dans la même transaction que la taxe ; le journal du joueur dit la taxe (`wealth_tax`) et affiche le solde du pot (`GET /pot`). La caisse de la résidence retraite, aussi évoquée par le ticket, n'est pas faite. Seul le dépassement est taxé : on ne descend jamais sous le seuil. Réglable par l'admin comme le reste des règles.

## Garderie

Pour s'absenter sans pause, on peut **confier son compagnon à un autre membre** (bouton « Lui confier mon compagnon » sur son profil). Le temps continue de passer : le gardien s'occupe du compagnon à la place du propriétaire.

- **Invitation** : le gardien la reçoit dans son journal et sur la page du village, et l'accepte ou la refuse. Sans réponse, elle expire au bout de 48 h. Un compagnon n'a qu'une garderie ou invitation à la fois (`daycare_exists`), et un membre ne garde que 2 compagnons à la fois (`daycare_full`).
- **Ce que le gardien peut faire** : nourrir, nettoyer, soigner, coucher, réveiller, régler la lumière, féliciter, gronder, caresser (`CARETAKER_ACTION_TYPES`). Pas dresser, jouer, offrir des objets, équiper, promener, partir en vacances ni prendre la retraite : ce sont les choix du propriétaire. Les règles du moteur s'appliquent comme pour le propriétaire (`not_hungry`, `asleep`…), qui peut lui aussi continuer de s'occuper de son compagnon.
- **Récompense** : 2 pièces par soin qui compte (nourrir, nettoyer, soigner), dans la limite de 30 pièces par jour partagée avec le jeu et le dressage. Les caresses ne rapportent rien et n'encombrent pas le journal du propriétaire ; les autres soins y apparaissent.
- **Fin** : le propriétaire reprend son compagnon (ou annule l'invitation), le gardien le rend, ou le séjour se termine de lui-même après 14 jours. Il se termine aussi si le compagnon part ou prend sa retraite. L'autre personne est prévenue dans son journal.
- **Pas de nouvelle règle du jeu** : le séjour est de la gestion d'accès (qui peut agir), pas de la simulation. Le moteur ne connaît que la liste des actions permises ; les durées (48 h, 14 jours, 2 compagnons) sont des constantes en temps réel de `api/src/social/daycare.ts`.

## Échanges

Deux membres peuvent s'échanger des objets (friandises, accessoires, et les objets qu'on ne trouve qu'en promenade) : bouton « Proposer un échange » sur le profil de l'autre. Les pièces font partie de l'échange (voir plus bas).

- **L'offre** : ce qu'on donne, et ce qu'on demande en échange (rien : c'est un cadeau). Jusqu'à 4 objets différents de chaque côté, 10 exemplaires au plus de chacun, un seul pour un accessoire ou une décoration (`TRADE_LIMITS`, `tradeProblem()` dans `shared/core/src/engine/trade.ts`). Il faut donner quelque chose, et pas le même objet des deux côtés.
- **Mise de côté** : faire une offre retire tout de suite les objets donnés du sac, pour qu'ils ne puissent pas être dépensés ou offerts ailleurs pendant l'attente. Un manque refuse l'offre sans rien retirer (`missing_item`). On ne peut avoir que 3 offres en attente (`trade_full`).
- **La réponse** : l'autre membre accepte ou refuse depuis la page du village ; le proposeur peut retirer son offre. Accepter échange les deux côtés **en une seule transaction** : si l'accepteur n'a pas ce qu'on lui demande (`missing_item`), rien ne bouge et l'offre reste ouverte. Deux réponses simultanées ne concluent qu'un échange (chaque changement d'état est pris par un `UPDATE … WHERE status = 'pending'`).
- **Rendu** : un refus, un retrait, ou 72 h sans réponse rendent les objets au proposeur, qui en est informé dans son journal.
- **Un accessoire ou une décoration ne se garde qu'une fois** : on n'en donne pas à quelqu'un qui l'a déjà, ni on n'en demande un qu'on a déjà (`trade_invalid`). Même règle pour les trouvailles de promenade (`isUnique()`).
- **Qui** : n'importe quel membre, pas seulement les favoris : les favoris sont privés et à sens unique (voir [FEATURES.md](FEATURES.md)), un échange demande l'accord de l'autre de toute façon, et les offres en attente sont plafonnées.
- **On ne demande que ce que l'autre a** : le formulaire n'affiche, côté « demandé », que le sac de l'autre membre (`GET /trades/targets/:id`, qui renvoie aussi sa liste d'envies, jamais son solde). Le serveur le vérifie aussi à l'offre : quantité insuffisante, `missing_item`. Rien n'est mis de côté chez l'autre : au moment d'accepter, c'est encore le sac qui décide.
- **Pièces** : un côté peut comporter des pièces (`offerCoins`, `requestCoins`, 1000 au plus, `TRADE_LIMITS.maxCoins`), sur **un seul côté** (`coins_both_sides` : on échange la différence). Donner uniquement des pièces est un cadeau valide, et acheter un objet 30 pièces = `offerCoins: 30` + l'objet demandé. Les pièces données sont retirées à l'offre (`not_enough_coins` si le solde manque) et rendues avec les objets en cas de refus, retrait ou expiration. Les pièces demandées doivent exister chez l'autre à l'offre, et sont de nouveau vérifiées à l'acceptation, dans la même transaction (un manque annule tout, l'offre reste ouverte). Choix : les pièces sont deux champs à part et non un « objet » du catalogue, pour que le sac et ses règles (accessoires, quantités) n'aient pas à les connaître.
- **Prévenir** : l'offre arrive dans le journal du destinataire et, s'il a activé les notifications, par un push (un clic ouvre le village).

### Liste d'envies

Sur la boutique, un cœur 🤍 sur chaque objet l'ajoute à sa liste d'envies (12 objets au plus, `TRADE_LIMITS.maxWishlist` ; `GET`/`PUT /wishlist`). Sur le profil d'un autre membre, dans le formulaire d'échange :

- les objets de **sa** liste que l'on possède sont marqués 💖 côté « tu donnes », et sa liste est rappelée côté « tu demandes » ;
- **« Lui demander un objet »** propose les objets de **notre** liste que l'autre possède (`POST /wishlist/ask`). L'autre reçoit une entrée de journal (`wish_request`, avec le nom et l'objet) et peut alors proposer un échange ou un cadeau depuis notre profil. Une demande par objet et par paire de membres toutes les 24 h (`wish_already_asked`, table `wish_asks`), pour que ce ne soit pas du harcèlement. Pas de push : c'est une envie, pas une alerte.

Choix : la boutique est le seul « marché » ; elle ne vend que des objets en vente, la liste peut tout de même contenir n'importe quel objet depuis l'API.

## Promenades

Avant de partir, le joueur choisit une **zone** (`WALK_ZONES`, dans `shared/core/src/engine/zones.ts`). Sans choix, c'est la prairie, comme avant l'arrivée des zones.

| Zone    | Dès le stade | Durée (× `outingHours`) | Énergie | Satiété | Lien | Pièces  | Objet trouvé | Ce qu'on y trouve                                                     |
| ------- | ------------ | ----------------------- | ------- | ------- | ---- | ------- | ------------ | --------------------------------------------------------------------- |
| Prairie | enfant       | 30 min (×1)             | −15     | −10     | +3   | 5 à 15  | 25 %         | biscuit, fraise, lait chaud, gâteau, rarement une couronne de fleurs  |
| Forêt   | ado          | 1 h (×2)                | −25     | −15     | +4   | 10 à 22 | 45 %         | mûre, champignon, fraise, lait chaud, rarement une couronne de fleurs |
| Plage   | adulte       | 2 h (×4)                | −35     | −20     | +5   | 20 à 40 | 30 %         | noix de coco, glace, gâteau, étoile de mer                            |

- **Énergie** : il faut le coût de la zone (météo comprise, voir plus bas) plus 5 pour partir (`too_tired` sinon). Un compagnon trop jeune se voit refuser la zone (`zone_locked`) ; un bébé ne part pas du tout (`too_young`).
- **Le hasard est tiré hors du moteur** : `rollFinds(zone, random)` est pure, elle reçoit la fonction de tirage (l'API passe `Math.random`, les tests des valeurs fixes). Les pièces sont tirées dans l'intervalle de la zone, puis une chance de trouver un objet, choisi selon les poids de la zone.
- **Les accessoires ne se trouvent qu'une fois** : trouver un accessoire qu'on possède déjà ne rapporte rien (les friandises, elles, s'empilent).
- **Les rencontres** ne dépendent pas de la zone : deux promenades qui se chevauchent dans le temps se croisent, où qu'elles aillent.
- **Données** : la zone est dans `outing.zone` (absente sur une promenade commencée avant les zones : c'est la prairie) et dans la colonne `walks.zone`. Toutes les valeurs du tableau sont dans `zones.ts` ; seule la durée de base (`outingHours`) se règle depuis l'écran Admin.

### Météo

Chaque zone a la météo du jour, la même pour tous les joueurs (`weatherAt()`, `shared/core/src/engine/weather.ts`). C'est une fonction pure du jour de jeu (dans le fuseau `GAME_TIMEZONE`, comme la nuit) et de la zone : pas de hasard, rien en base, et le web la calcule seul pour afficher la prévision de chaque zone.

| Météo      | Effet sur la promenade                                        |
| ---------- | ------------------------------------------------------------- |
| Ensoleillé | +25 % de pièces trouvées                                      |
| Nuageux    | aucun                                                         |
| Pluie      | ×1,5 de chance de trouver un objet, mais −5 d'énergie de plus |
| Vent       | +10 % de pièces, mais ×0,7 de chance de trouver un objet      |

- **Probabilités** (`ZONE_WEATHER`) : la forêt est la plus pluvieuse (40 % de pluie), la plage la plus ensoleillée (45 %) et la plus venteuse (30 %), la prairie entre les deux.
- **La météo qui compte est celle du jour du départ** : elle sert à l'énergie demandée et prélevée au départ (`walkEnergyCost()`) et aux trouvailles (`rollFinds(zone, random, weather)`), même si la promenade finit le lendemain. `WalkResponse.weather` la rappelle au retour.
- **L'énergie est dépensée au départ**, jamais à la récupération de la promenade : récupérer les gains est une action du joueur et ne doit pas vider un tamago qui a dormi ou qui est déjà épuisé.
- Les pièces de la météo s'ajoutent avant le bonus d'un événement programmé (`walk_coins`), qui les multiplie ensuite.
- **Retour automatique** : quand la page d'accueil est ouverte et que la promenade se termine, l'appli appelle d'elle-même `POST /pet/walk/return` (une seule tentative par promenade) et affiche le récit. Le bouton « Rentrer » reste le recours si la page était fermée ou si l'appel échoue.

## Fiche de personnage et événements de promenade

Tickets #57 (fiche de personnage) et #58 (événement tiré au sort à chaque promenade, quête). Tout est dans `shared/core/src/engine/rpg.ts` ; la page web est `/sheet`.

### Statistiques

Cinq statistiques RPG, distinctes des besoins (satiété, bonheur…) : **vigueur, agilité, astuce, charme, chance** (`RPG_STATS`). Chacune vaut 1 à la naissance (2 pour celle que favorise le tempérament, `TEMPERAMENT_BONUS`) et gagne 1 point par 10 points d'expérience (`XP_PER_POINT`), jusqu'à 20 (`MAX_STAT`). Le **niveau** est 1 plus le total des points gagnés.

| Statistique | Elle grandit avec                                                      | Elle sert à                                                             |
| ----------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Vigueur     | Promenade terminée (+2 prairie, +3 forêt, +4 plage)                    | (réservée : endurance, à exploiter par d'autres règles)                 |
| Agilité     | Jouer (+2) ; mésaventures de promenade                                 | Atténue les pertes d'une mésaventure (1 point de moins par 2 d'agilité) |
| Astuce      | S'entraîner (+3) ; énigmes et conseils                                 | Condition de l'énigme de la quête de l'ermite (astuce 2 ou plus)        |
| Charme      | Caresse prête (+2, les 10 premières du jour) ; rencontres de promenade | (réservée)                                                              |
| Chance      | Trouvailles de promenade                                               | +10 % de poids par point sur les trouvailles du tirage                  |

- **Lecture propre** : `characterSheet(state)` (valeurs, progression, niveau, quêtes, souvenirs) et `statOf(state, stat)` sont les points d'entrée pour toute autre règle (économie, concours…). Les données brutes sont dans `PetState.rpg` (`xp`, `quests`, `history`), facultatif : absent tant que rien n'a été gagné, donc aucun compagnon existant n'a besoin de migration (ni de migration SQL : c'est dans le JSONB de l'état).
- **Gains** : `gainXp()` ajoute l'expérience (plafonnée) et émet un `stat_up` à chaque point gagné. Seules les actions limitées naturellement (énergie, délai de caresse, promenade) donnent de l'expérience : pas de gain sur les félicitations, qui se répètent sans limite.

### Événement de promenade

- À chaque retour (`endOuting`), le moteur tire **un événement** dans la table `WALK_EVENTS` : rien de spécial, découverte, rencontre (PNJ), mésaventure ou étape de quête. Il dépend du **stade** (`minStage`), de la **zone** (`zones`), de la **quête** en cours et d'une condition de statistique.
- **Déterministe** : `pickWalkEvent(state, zone, seed)`. La graine est un paramètre facultatif de l'action (`{ type: 'endOuting', seed }`) ; par défaut elle est dérivée du compagnon et de l'heure de départ (`walkSeed`), donc l'événement d'une promenade est fixé dès qu'elle commence et ne peut pas être « retiré » en rappelant l'API. Le moteur ne tire aucun dé.
- **Pas de limite quotidienne** ajoutée : on ne bride pas les promenades (l'énergie les limite déjà) ; l'événement a lieu à chaque promenade. Choix à revoir si l'équilibre l'exige.
- **Effets** : besoins du compagnon (appliqués par le moteur), expérience, quête, souvenirs. Les **pièces** et l'**objet** de l'événement ne sont pas au compagnon : ils sont dans les données de l'événement `walk_event` (`coins`, `item`) et l'API les ajoute à ce que la promenade rapporte (`found` ; bonus d'événement admin et règle « un accessoire une fois » appliqués).
- **Textes** : aucune phrase côté moteur ni API. L'événement est un code (`data.walk`, `kind`, `zone`) ; le texte est `rpg.event.<id>` dans `web/src/lib/i18n/locales/{fr,en}/rpg.ts`. Ajouter un événement : une entrée dans `WALK_EVENTS`, deux textes, un test si une règle change.
- **Journal** : les événements `stat_up` et les étapes de quête passent par le journal d'activité (`pet_event`) ; les autres récits ne s'affichent que dans la fenêtre de retour de promenade.

### Souvenirs et quête

- `rpg.history` garde les 12 derniers événements (`HISTORY_SIZE`) : de quoi afficher les souvenirs et vérifier ce qu'il s'est passé.
- `rpg.quests` retient l'étape atteinte de chaque quête (`QUESTS`). Un événement de quête (`quest: { id, step }`) n'est possible que si la quête est exactement à cette étape, et la fait avancer. Un événement avec `questHold` ne fait que se répéter (nouvelle tentative).
- **Quête « L'ermite de la forêt »** (`hermit`, 3 étapes) : 1. rencontre dans la prairie ou la forêt (dès le stade enfant) ; 2. énigme : demande astuce 2 ; sinon l'ermite pose l'énigme sans succès (`hermit_riddle_failed`, +5 d'astuce) et on réessaie ; 3. remerciements : 40 pièces et une couronne de fleurs (gardée une seule fois). Ces événements ont un poids fort (40) pour que la chaîne avance en quelques promenades. Une fois terminée, elle ne revient plus.

## Vacances

Le propriétaire peut mettre son compagnon en pause (« Partir en vacances » sur l'écran d'accueil), pour ne pas le voir partir pendant un voyage.

- **La simulation s'arrête** : besoins, cacas, maladie, caprices, sommeil et croissance ne bougent plus (`simulate()` rend l'état tel quel). Aucune alerte, aucune notification, et l'humeur est « En vacances ».
- **Le temps d'absence ne compte pas** : au retour, toutes les dates que le compagnon attendait (naissance, début du stade, prochain caca, prochain caprice, début de la maladie, besoins en cours) sont repoussées d'autant. Il ne vieillit donc pas, et rien n'est dû à l'instant du retour. Un test vérifie qu'une vie avec une pause au milieu donne le même compagnon qu'une vie sans.
- **Rien d'autre n'est possible** : toute action est refusée (`on_vacation`), sauf « Revenir de vacances ». Les visiteurs ne peuvent ni caresser ni offrir de friandise ; ils voient le compagnon, avec son humeur.
- **Où et quand** : pas pour un œuf, pas pendant une promenade.
- **Des limites contre les abus** : les vacances se terminent d'elles-mêmes au bout de `vacationMaxHours` (14 jours), et on ne repart qu'après `vacationCooldownHours` (7 jours) depuis le retour (`vacation_cooldown`). Les deux sont des règles modifiables depuis l'écran Admin, en heures de jeu comme les autres durées. Le retour automatique est calculé par `simulate()` à l'instant exact de la limite, donc il ne dépend pas du moment où quelqu'un ouvre l'application ; il apparaît dans le journal.
- **La garderie est l'autre façon de s'absenter** : voir « Garderie » ci-dessous. Les deux ne se cumulent pas (on ne confie pas un compagnon en vacances, qui n'a besoin de personne).

## Erreurs de soin et évolution

Une **erreur de soin** est comptée quand l'une de ces situations dure plus d'une heure : satiété à 0, bonheur à 0, 4 cacas, maladie. Chaque erreur coûte aussi −5 de lien.

À chaque changement de stade, la forme est choisie selon les erreurs commises **pendant le stade qui se termine** :

| Forme     | Condition                                                            |
| --------- | -------------------------------------------------------------------- |
| Rayonnant | ≤ 1 erreur, discipline ≥ 50 et lien ≥ 30 (bébé : lien ≥ 5 seulement) |
| Chenapan  | ≥ 4 erreurs, ou discipline < 25 (sauf en sortant du stade bébé)      |
| Doux      | tous les autres cas                                                  |

## Jour et nuit

Le jeu a un cycle jour/nuit calé sur l'horloge du **fuseau configuré** (`GAME_TIMEZONE`, heure d'été comprise : le décalage est recalculé toutes les 30 s). Avec une vitesse du temps accélérée, la journée du jeu est accélérée aussi.

**Heure du coucher par stade.** Chaque stade a sa propre nuit : les petits se couchent plus tôt et se lèvent plus tard.

| Stade  | Coucher | Lever |
| ------ | ------- | ----- |
| Bébé   | 19 h    | 8 h   |
| Enfant | 20 h    | 7 h   |
| Ado    | 21 h    | 7 h   |
| Adulte | 22 h    | 7 h   |
| Ancien | 21 h    | 8 h   |

L'œuf n'a pas de nuit. Les heures générales de la règle `night` (`startHour` 21, `endHour` 7) servent aux stades qui n'ont pas la leur. L'écran d'accueil affiche l'heure de coucher du compagnon. Quand il change de stade, il adopte la nuit du nouveau stade.

- **Lumière allumée à l'heure du coucher** : un compagnon éveillé est agité, son bonheur baisse **×1,5** plus vite (`awakeHappinessFactor`). Un rappel s'affiche. Ça ne s'applique pas pendant une promenade.
- **Lumière éteinte** (à l'heure du coucher du stade, ou jusqu'à 3 h avant : `tuckInHours`) : il s'endort tout seul, sans le malus de l'épuisement, et **dort jusqu'au lever** même avec l'énergie pleine. Le coucher en avance sert au joueur qui passe en début de soirée : sans lui, un compagnon couché trop tôt se réveillait la nuit, faisait ses besoins sans personne et tombait malade (vu en simulation).
- **Au lever**, la lumière se rallume toute seule et il se réveille (s'il a récupéré toute son énergie).
- **Réveiller** un compagnon rallume la lumière (sinon il se rendormirait aussitôt). Coucher, réveiller et l'épuisement fonctionnent comme avant.
- Tout est réglable depuis l'écran Admin (`night`) : heures générales, heures de chaque stade (`stages`), décalage horaire, facteur. Si le début et la fin sont égaux, il n'y a pas de nuit. Les surcharges sont **fusionnées clé par clé, à tous les niveaux** : `{ "night": { "stages": { "baby": { "startHour": 18 } } } }` ne change que le coucher des bébés.

## Limites des soins (anti-spam)

- **Jouer** : un jeu tiré au hasard parmi six (gauche ou droite, plus ou moins, pierre-feuille-ciseaux, attrape, écho, chatouilles), dont le score de 0 à 3 est calculé par le client et envoyé à l'action (le moteur le borne, et le quota limite les parties). À _attrape_, des friandises tombent pendant 12 s et il faut les rattraper dans un panier (souris, doigt ou flèches) sans prendre les 💩🌶️🧦, qui en retirent une ; 3, 6 et 9 attrapées donnent 1, 2 et 3 (`web/src/lib/catch.ts`). Quota : **3 jeux d'affilée** (`playMaxCharges`) ; ensuite le compagnon « en a assez de jouer » (`tired_of_playing`) et **un jeu revient toutes les 30 minutes** réelles (`playRefillSeconds`). L'état est `playCharges` / `playChargesAt` (absents = quota plein, donc compatible avec les compagnons existants). Le moteur expose `playChargesLeft()` et `nextPlayChargeAt()` ; le quota est en temps réel, pas en temps de jeu. Le mini-jeu est tiré au hasard côté web ; le score 0-3 envoyé reste le même. **Écho** : le compagnon allume une suite de 3, 4 puis 5 couleurs, chaque suite répétée sans erreur vaut 1 point. **Chatouilles** : 10, 18 et 26 pressions en 6 s (le temps part au premier appui) valent 1, 2 et 3. Règles pures dans `web/src/lib/minigames.ts`.
- **Féliciter** : **une fois toutes les 30 minutes** (`praiseCooldownSeconds`, erreur `praise_cooldown`, état `lastPraiseAt`), gardien en garderie compris. Les boutons sont grisés avec l'heure de retour.
- **Nourrir** reste limité par la satiété (`not_hungry`) ; son coût en pièces/stock est traité à part (inventaire).

## Caprices et discipline

À partir du stade enfant, il réclame de l'attention sans raison environ toutes les 10 h. On a 3 heures pour réagir (`tantrumWindowHours`, 30 minutes avant l'équilibrage : aucun joueur ne passait assez souvent pour en attraper un, et tous les compagnons finissaient Chenapan).

- **Grandir apaise** (ticket #193, `shared/core/src/engine/maturity.ts`) : la discipline et le lien **s'effritent** avec le temps, d'autant plus que le compagnon est jeune (`frayByStage` : enfant ×1,3, ado ×1,1, adulte ×0,3, ancien ×0,2). La discipline baisse de 0,3 par heure (`disciplineDecayPerHour`), le lien de 0,05 (`bondDecayPerHour`, nouveau : il n'y avait que les erreurs de soin et les gronderies à tort pour le faire baisser). En devenant **adulte**, le compagnon **consolide** 60 % de sa discipline et de son lien (`consolidationShare`, état `consolidated`) : ils ne descendent plus en dessous, une éducation et un lien acquis pour de bon. Les **caprices** sont deux fois plus espacés chez l'adulte (`tantrumByStage`), sauf pour un **farceur**, qui reste turbulent (les anciens n'en font déjà plus). Ces réglages ont été vérifiés avec `balance.spec.ts` (un joueur de deux visites par jour ne tombe pas dans la branche Chenapan) : des valeurs plus dures l'y faisaient tomber.
- **Adulte distant : bêtises et désobéissance** (ticket #194) : un adulte (ou ancien) dont le **lien est sous 25** (`defiantBond`) est _frondeur_ (`isDefiant()`, calculé, pas stocké : il redevient sage dès que le lien remonte). Il fait une **bêtise** toutes les 8 h de jeu quand il est éveillé et chez lui (`mischiefIntervalHours`, événement `mischief`) : il se salit exprès (propreté −8 ; pas un caca de plus : un seul entre deux visites quotidiennes suffisait à l'infecter, ticket #240), une gamelle renversée (une ration perdue, ou satiété −8 si elle est vide) ou une bouderie (bonheur −8), et sa discipline baisse de 2. Le genre est tiré de l'heure (déterministe). Il **n'écoute qu'à moitié** au dressage (×0,5, `defiantTrainFactor`). Comme le lien consolidé à l'âge adulte ne descend plus sous sa valeur (voir ci-dessus), un mauvais lien d'adolescent pèse longtemps ; câlins, soins et souhaits exaucés le font remonter. L'accueil l'explique d'un message. **Faire la paix** : l'action `reconcile` (bouton 🤝 de l'accueil, réservée à un compagnon frondeur : `not_defiant`) donne lien +6 et bonheur +10 et repousse sa prochaine bêtise d'un intervalle ; une fois toutes les 4 h de jeu (`reconcile_cooldown`, `reconcileBond`, `reconcileCooldownHours`). Il faut quelques essais étalés sur une journée pour repasser au-dessus de 25 : un effort, pas un clic. Idées pour plus tard : d'autres désobéissances (refuser de manger, partir en promenade sans permission).
- **Aide à la discipline** (ticket #192) : l'ancien texte permanent de l'accueil est remplacé par une aide contextuelle. Elle s'affiche quand le compagnon a au moins atteint le stade enfant, que sa discipline est sous 25 (`disciplineHelpBelow`) et qu'elle n'est pas montée depuis 24 h de jeu (`disciplineHelpHours`) : « zéro depuis longtemps » comme « stagne », car un premier « gronder » fait par erreur ne doit pas masquer le problème. Le moteur retient `disciplineRaisedAt` (dernier gain de discipline) et expose `needsDisciplineHelp()`. Les explications détaillées sont dans la page **Guide** (`/guide`, bouton ❓ de l'en-tête), qui centralise les aides.
- **Dressage : pas quand il est fatigué** (ticket #239) : sous 20 d’énergie (`TIRED_ENERGY`, le seuil de l’alerte « Fatigué »), le moteur refuse la séance (`too_tired`) et l’accueil grise les trois boutons en disant pourquoi. La « Fatigue » qui suit la caféine est un autre effet (elle fait brûler plus d’énergie) et n’interdit rien à elle seule.
- **Dressage : un test d'adresse** (ticket #191) : une séance n'est plus un clic. Choisir un tour (liste) et une intensité (voir ci-dessous) ouvre un **test** : un curseur va et vient sur une barre, il faut l'arrêter dans la zone (`web/src/lib/skillcheck.ts`). Plus le tour est maîtrisé (étoiles), plus la zone est étroite et le curseur rapide. Le résultat de 0 à 3 part avec l'action (`train.check`) et multiplie le progrès : ×0,25, ×0,7, ×1, ×1,4 (`TRAIN_CHECK_GAIN`). Un test raté (0) laisse le compagnon distrait : ni discipline ni expérience d'astuce. Sans `check`, c'est une séance moyenne (2), comme avant. Le compagnon astucieux apprend un peu plus vite : +2 % par point d'astuce (`TRAIN_WIT_BONUS`). Comme pour les mini-jeux, le résultat vient du client (le moteur le borne ; énergie et satiété coûtent pareil).
- **Dressage : choix de l'intensité** (ticket #213) : le pad de gestes est retiré (peu intuitif sur ordinateur, moins pratique qu'un bouton, et il causait un décalage au toucher sur téléphone, tickets #211 et #217 ; l'élargissement de ses marges, ticket #212, devient sans objet) ; le bouton unique « Entraîner » laisse place à trois boutons : séance **douce**, **normale** ou **intense** (`train.intensity`, absente = normale, comme avant). Le moteur applique `trainEnergy` (énergie −5, −8, −12) et `trainGain` (progrès ×0,7, ×1, ×1,3), deux règles réglables par l'admin. Côté web, l'intensité règle aussi le test d'adresse (`INTENSITY_SLOWDOWN`, `INTENSITY_WIDENING`) : douce = curseur 1,6× plus lent et zone 1,3× plus large, normale = 1,25× et 1,1×, intense = le défi d'origine. Le test était jugé trop rapide : la séance normale l'est donc moins qu'avant. Au toucher, le curseur s'arrête dès l'appui (et non au clic qui suit), sans délai sur téléphone.
- **Gronder** pendant un caprice : discipline +25. Avec le dressage (+4 par séance, `trainDiscipline`), c'est ce qui fait gagner de la discipline (qui décroît avec le temps) : elle accélère le dressage (+1 % de gain par point) et oriente l'évolution (`radiant` à partir de 50, `unruly` sous 25). Gronder n'a donc de sens que face à un caprice, et l'accueil l'indique alors par un message ; sans caprice, c'est puni (bonheur −10, lien −3). Décision (ticket #53) : on garde l'action avec ce compromis, sans nouvelle règle.
- **Gronder** sans caprice : bonheur −10, lien −3.
- **Féliciter** pendant un caprice : discipline −5.
- **Ignorer** le caprice : discipline −4 (`tantrumIgnoredDiscipline`).

## Espèces, apparence et tempérament

Sept espèces, toutes des créatures abstraites qui évoquent un animal : **Mochi** (blob), **Pyon** (lapin), **Kumo** (nuage), **Koro** (chien), **Nyao** (chat) **Toge** (hérisson) et **Kame** (tortue). **Les espèces sont purement visuelles** : aucune n'a de règle propre, aucune n'est meilleure qu'une autre.

À l'adoption, le joueur choisit l'espèce, la teinte et le nom. Le serveur tire en plus une **graine aléatoire** dont le moteur déduit (`rollTraits`, `shared/core/src/engine/traits.ts`) :

- un **motif** de pelage : uni, taches, rayures ou dégradé (cosmétique) ;
- un style d'**yeux** : ronds, endormis, brillants ou rusés (cosmétique) ;
- un **tempérament**, qui modifie légèrement les règles.

Les traits sont stockés dans l'état du compagnon et révélés à l'éclosion (le journal et la page d'accueil l'annoncent). Tant que c'est un œuf, **l'API ne les envoie pas** (ni au propriétaire ni dans le village) : le navigateur ne peut donc pas les lire à l'avance, et il recharge l'état du serveur dès que sa prédiction locale voit l'éclosion. Un compagnon créé avant l'ajout des traits en reçoit de façon déterministe à partir de son nom et de sa date de naissance.

Le tempérament est tiré **indépendamment de l'espèce**. Chacun a **un avantage et un inconvénient**, avec des multiplicateurs bornés entre ×0,7 et ×1,5 (un test le vérifie pour tout tempérament ajouté) :

| Tempérament | Avantage                           | Inconvénient                 |
| ----------- | ---------------------------------- | ---------------------------- |
| Gourmand    | bonheur baisse ×0,85               | satiété baisse ×1,3          |
| Dormeur     | récupère l'énergie ×1,3 en dormant | énergie baisse ×1,3          |
| Câlin       | lien gagné par caresse ×1,5        | bonheur baisse ×1,2          |
| Farceur     | satiété baisse ×0,85               | caprices ×1,4 plus fréquents |
| Propre      | propreté baisse ×0,7               | énergie baisse ×1,15         |
| Costaud     | perte de santé malade ×0,7         | satiété baisse ×1,15         |

Les valeurs sont la règle `temperaments` de `GameRules` : un admin peut les modifier depuis l'écran Admin (JSON), par exemple `{ "temperaments": { "greedy": { "satietyDecay": 1.2 } } }`. Une surcharge ne change que les multiplicateurs donnés (on ne peut pas en retirer un, seulement le mettre à 1) ; chaque valeur doit rester entre ×0,5 et ×2. L'admin peut casser la règle « un avantage, un inconvénient » ; seules les valeurs par défaut sont contrôlées par un test.

## Actions

| Action                 | Effet                                                                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nourrir                | Ration simple (satiété +20) ou repas du sac, voir « Repas ». Refusé à partir de 80 de satiété                                                                                                  |
| Friandise              | Selon l'objet (voir la boutique), lien +1                                                                                                                                                      |
| Jouer (score de 0 à 3) | Bonheur +10 + 5 × score, énergie −10, satiété −3, poids −1, lien +2. Il faut au moins 10 d'énergie                                                                                             |
| Nettoyer               | Retire les cacas, propreté à 100 (un seul geste suffit)                                                                                                                                        |
| Soigner                | Soins de base ou remède du sac, voir « Maladies et soins »                                                                                                                                     |
| Coucher / Réveiller    | Coucher seulement si énergie < 90. Réveiller coûte −10 bonheur                                                                                                                                 |
| Lumière                | Éteindre : seulement la nuit. Rallumer : à tout moment (voir « Jour et nuit »)                                                                                                                 |
| Caresser               | Bonheur +3, au plus une fois toutes les 15 s ; lien +1 et 2 XP de Charme (`caressCharmXp`) pour les 10 premières caresses du jour de jeu (`caressBondPerDay`)                                  |
| Dresser                | Énergie −5 / −8 / −12 (douce / normale / intense), satiété −3, discipline +4, progrès de 8 × (1 + discipline/100), divisé par deux si bonheur < 50 Progrès ×0,7 / ×1 / ×1,3 selon l'intensité. |
| Vacances / Retour      | Pause complète du compagnon, voir « Vacances ». Refusé pour un œuf ou pendant une promenade                                                                                                    |
| Pension                | Pause payante avec gains et objets, voir « Week-end à la pension »                                                                                                                             |
| Promenade              | Selon la zone (voir « Promenades »). Au départ : énergie selon la zone et la météo. Au retour : bonheur +15, satiété et lien selon la zone, pièces et objets trouvés                           |

## Chambre

Chaque joueur a une chambre, où vit son compagnon : on la voit à l'accueil, sur la page de visite et sur le profil. Elle se décore avec des **décorations** achetées à la boutique (objets de type `decor`, gardés une seule fois comme les accessoires). La page `/room` (lien « Personnaliser » à l'accueil) regroupe toute la personnalisation : décoration et **accessoire équipé** sur le compagnon, avec l'aperçu de la chambre ; l'onglet Dressage de l'accueil ne sert plus qu'à dresser.

- **Trois emplacements** (`DecorSlot`) : un **mur** (papier peint étoilé 60, prairie 60, océan 90, coucher de soleil 75, bonbon 80), un **sol** (parquet 40, tatami 60, nuages 90, pelouse 50, damier 55) et jusqu'à **6 objets** posés dans la pièce (règle `maxRoomProps`, réglable par un admin) : plante 45, lampe 70, coussin 50, bocal à poissons 120, bibliothèque 85, ours en peluche 65, globe 95. Mur et sol sont facultatifs : sans eux, la chambre garde le ciel simple d'avant.
- **Règles** (`roomProblem()` dans `shared/core/src/engine/room.ts`, pures) : la décoration doit exister, aller à son emplacement (`wrong_slot`), ne pas être en double, ne pas dépasser 3 objets, et être possédée. L'API les applique à `PUT /room`, qui remplace toute la chambre d'un coup (`room_invalid`, `room_not_owned`).
- **Ce qu'on voit** (`visibleRoom()`) : la chambre est rangée en base (`players.room`, JSON), mais on n'affiche que ce que le propriétaire possède encore. Donner une lampe dans un échange la retire donc de la chambre, sans rien casser ; la retrouver la remet là où elle était.
- **La nuit**, une chambre décorée s'assombrit ; sans décoration, le ciel de nuit habituel.
- Les décorations s'échangent, se demandent dans une liste d'envies et se donnent par code cadeau comme les autres objets.

## Économie

| Source                                                                | Pièces                             |
| --------------------------------------------------------------------- | ---------------------------------- |
| Inscription                                                           | 50                                 |
| Bonus quotidien                                                       | 20                                 |
| Jouer / dresser                                                       | +2 / +1, au plus 30 par jour       |
| Promenade                                                             | 5 à 15 (prairie) à 20 à 40 (plage) |
| Petit boulot du joueur (toutes les heures)                            | 0 à 10                             |
| Travail du compagnon (toutes les 2 heures)                            | 1 à 12, selon ses talents          |
| Caresser le compagnon d'un autre (une fois par jour et par compagnon) | 3                                  |

**Apparence** : le motif du corps (`pattern`, tiré au hasard à la naissance) et les cheveux (`hair`, absents au départ) se choisissent ensuite librement. L'action `style` (`pattern` + `hair`) est gratuite, sans limite, réservée au propriétaire et refusée sur un œuf ; un motif ou des cheveux inconnus donnent `unknown_style`. Elle réécrit `traits` (`pattern`, `hair`) en gardant tempérament, yeux et longévité : le choix reste purement esthétique. Les cheveux sont facultatifs dans les traits, donc rien à migrer.

**Vêtements** : un compagnon porte un accessoire (`equipped`) **et** un vêtement (`outfit`), indépendants. Les vêtements sont des objets de type `clothing` (`isClothing()`), gardés une seule fois comme les accessoires ; l'action `dress` (`item` ou `null` pour l'ôter) refuse tout ce qui n'en est pas (`unknown_item`) et l'API vérifie qu'on le possède. Prix : T-shirt 90, salopette 130, cape 160, kimono 220. Comme `outfit` est facultatif dans l'état, les compagnons existants n'ont rien à migrer.

Repas : bol de riz 10, ragoût 14, poisson 20, salade de fruits 12. Remèdes : sirop 15, antibiotique 30, tisane digestive 20, vitamines 20. Prix : biscuit 8, fraise 12, lait chaud 15, gâteau 30, nœud 50, chapeau de fête 60, écharpe 70, chapeau 80, oreilles de chat 90, lunettes 120, casque audio 150, couronne 300. Décoration : de 40 (parquet) à 120 (bocal à poissons), voir « Chambre ». Un accessoire ou une décoration ne s'achète qu'une fois, seul : `POST /shop/buy` refuse un second exemplaire ou un lot (`already_owned`), même si le joueur n'a plus assez de pièces ; le contrôle est refait une fois la ligne du joueur verrouillée, pour que deux achats simultanés ne passent pas tous les deux. Les objets qu'on ne trouve qu'en promenade (mûre, champignon, noix de coco, glace, couronne de fleurs, étoile de mer) ne sont pas vendus : la boutique les refuse (`not_for_sale`).

## Travail

Idée du ticket 56 (revenu de base + gagner sa vie). Le **revenu de base** existe déjà : le bonus quotidien de 20 pièces (`DAILY_BONUS`, une fois par jour calendaire). Le travail s'y ajoute pour financer soins et nourriture. Tout le calcul est dans `shared/core/src/engine/work.ts` (constantes `WORK`), page « Travail » dans l'application.

- **Petit boulot du joueur** : un jeu d'adresse au marché, tiré au hasard à chaque fois parmi trois : des **calculs** (additions et soustractions mélangées), la **caisse** (le panier d'un client, des articles en emojis avec quantité et prix unitaire : combien doit-il payer ?) ou **compter** les fruits d'une étagère. L'ancien jeu « monnaie à rendre » (un client paie x avec un billet de x) a été retiré : seul le nombre changeait à l'écran, et ce n'étaient que des soustractions, désormais mêlées aux additions. Toujours 5 questions à choix parmi 3 réponses, côté client (`web/src/lib/work-games.ts`, règles pures et testées). Le score (0 à 5) est envoyé à `POST /work/player` et payé 2 pièces par point (`playerWage`). Limite : une fois par heure (`work_cooldown` sinon, avec `availableAt`). Choix assumé : le score vient du client comme pour le mini-jeu de jeu ; le plafond (10 pièces par heure) borne la triche.
- **Travail du compagnon** : `POST /work/pet`, une fois toutes les 2 heures, à partir du stade enfant (`too_young`, `too_tired` sous 30 d'énergie, `too_hungry` sous 30 de satiété). L'action moteur `work` coûte énergie −25, satiété −10, bonheur −5, hygiène −5. Le salaire (`petWage`) va de 2 à 8 pièces selon l'**aptitude** (`petAbility`, 0 à 1 : 40 % tours appris, 25 % discipline, 20 % lien, 15 % humeur ; un enfant est moins constant qu'un adulte), multiplié par une **chance** de ×0,5 à ×1,5.
- **Hasard** : le moteur reste pur et déterministe. Le serveur tire une graine (`randomInt`) et la passe à `petWage(state, seed)` ; la chance en est dérivée par `workLuck` (hachage FNV de la graine). Même compagnon et même graine, même salaire. Le salaire est calculé sur l'état du compagnon avant que le travail ne le fatigue.
- **Limites** : deux colonnes `last_work_at` et `last_pet_work_at` sur `players`, prises par une seule instruction conditionnelle (deux demandes simultanées ne passent pas toutes les deux). Un refus du moteur annule la transaction : le temps d'attente n'est pas consommé. Les gains du travail ne comptent pas dans le plafond de 30 pièces par jour du jeu et du dressage.
- Les statistiques de compagnon d'autres chantiers (RPG, etc.) pourront entrer dans `petAbility` ; seules les statistiques existantes sont utilisées ici.

## Outils d'administration (supervision)

Les métriques cachées d'un compagnon (énergie, propreté, discipline, lien, erreurs de soin, pression de maladie, longévité) ne sont montrées qu'à son propriétaire, à la personne qui le garde (garderie) et aux **admins**. Côté serveur, la visite (`GET /api/village/:petId`), les réponses aux actions de visite et le profil d'un membre vident ces champs (`redactForVisitor`) pour tout autre visiteur : l'interface n'est pas la seule protection. Pour un admin, un interrupteur « Mode admin » sur la fiche (la sienne) et sur la visite d'un autre compagnon affiche ces métriques, plus le tempérament, la longévité, la forme, le poids et les progrès de chaque tour (`AdminInspect`).

## Concours

Chaque semaine (du lundi au dimanche, fuseau `GAME_TIMEZONE`, comme l'objectif communautaire), deux concours, à l'écran « Concours » :

- **Tours** : le score est la somme des progrès du compagnon dans les 4 tours (de 0 à 400, `trickScore`). Seule l'**inscription** est manuelle : pendant la semaine, le score **suit le compagnon** (il est recalculé quand on consulte le classement et à chaque fois que le compagnon est enregistré, après une action par exemple, `trickEntry`), et il est **figé** à la fin de la semaine, quoi que le compagnon apprenne ensuite. La place d'inscription (qui départage les égalités) reste la première. Les résultats d'une semaine terminée sont définitifs (ticket #236). Un admin peut recalculer le score d'un membre pour la semaine en cours uniquement (`POST /api/admin/contests/tricks/refresh`). Pas pour un bébé, qui ne peut pas être dressé.
- **Affichage** (ticket #238) : le classement des tours montre les deux valeurs en pourcentage de leur maximum (tours sur 400, `TRICK_SCORE_MAX` ; comportement sur 200, `MANNERS_MAX`), arrondis à l'entier inférieur pour que 100 % veuille dire le maximum. C'est un affichage seulement : le classement compare les valeurs brutes (et les paliers de comportement), donc deux lignes au même pourcentage ne sont pas forcément à égalité.
- **Beauté** : la communauté vote. Un vote par semaine et par membre, pour le compagnon de quelqu'un d'autre (pas le sien), parmi les inscrits ; on peut changer d'avis et le vote se déplace. Le score est le nombre de votes ; on peut voter sans être inscrit. Les accessoires, qu'on voit sur le compagnon, y aident.
- **Conditions** : un compagnon vivant, éclos et pas en vacances (`still_an_egg`, `too_young`, `on_vacation`, `pet_gone`).
- **Classement** : par score, puis, pour le concours de tours, par **comportement** (`manners` : discipline + lien, de 0 à 200, mis à jour avec le score ; ticket #199), comparé par **paliers** de 10 points (`contestMannersStep` ; ticket #237), puis par ordre d'inscription (deux inscrits n'ont jamais la même place, `rankEntries`). Les adultes qui savent tout (400) ne sont donc plus départagés par la seule rapidité d'inscription. Le comportement baisse en permanence : les paliers évitent qu'un point perdu coûte une place. Ils se comptent depuis le haut (191 à 200 forment le premier), donc un compagnon au maximum peut perdre jusqu'à 9 points sans reculer ; au passage d'un palier à l'autre, un seul point suffit encore. Le palier en vigueur s'applique aussi au classement affiché pour la semaine passée. Chaque classement montre les 20 premiers et, toujours, la place du joueur. Les compagnons sont affichés à leur état du moment, pas à celui de l'inscription.
- **Récompenses** : les trois premiers de chaque concours de la semaine **précédente** gagnent 50, 30 et 15 pièces (`CONTEST_PRIZES`), à récupérer une fois (`already_claimed` ensuite, `no_prize` hors podium). La prise est décidée par une seule instruction : deux demandes simultanées ne paient qu'une fois.
- **Limites assumées** : la communauté est fermée (des membres d'un serveur Discord) et le vote est public pour l'application, mais rien n'empêche des comptes multiples de voter ; ce n'est pas protégé. Les résultats ne sont pas annoncés dans le salon Discord.

## Codes cadeaux et événements

Deux outils d'animation, réservés aux admins (écran Admin) :

- **Codes cadeaux** : un code (lettres, chiffres et tirets, 4 à 24 caractères, stocké en majuscules : la casse n'a pas d'importance) donne des pièces (jusqu'à 1 000) et des objets (4 sortes au plus, 20 exemplaires de chacune). Chaque membre ne peut l'utiliser qu'une fois, jusqu'à un nombre d'utilisations total et une date limite facultative ; un admin peut le désactiver. Les membres l'entrent dans la boutique. Un code désactivé est traité comme un code inconnu. Le dernier usage est pris en une seule instruction : de deux membres simultanés, un seul l'obtient (`code_used_up` pour l'autre), et une tentative refusée ne compte pas comme un usage. La saisie est limitée (10 essais par minute) pour qu'un code ne se devine pas.
- **Événements** : un bonus pour tout le monde pendant quelques jours (14 au plus), annoncé sur un bandeau de l'application et dans le salon Discord (avec l'heure affichée dans le fuseau de chacun). Quatre effets : pièces trouvées en promenade (+ %), bonus du jour (+ %), pièces des caresses de visite (+ %) et réduction de la boutique (− %, 90 % au plus : jamais gratuit). Plusieurs événements du même effet en même temps ne s'additionnent pas : le meilleur compte. Les calculs sont dans `shared/core/src/engine/events.ts` (`boosted`, `discounted`, `bestPercent`) ; le serveur les applique quand il verse des pièces ou fixe un prix, et la boutique affiche le prix réduit.

## Modération des noms

- **Mots interdits** : une liste tenue par les admins. Elle est vérifiée à l'adoption (`name_not_allowed`), sans tenir compte des majuscules, des accents, des espaces ni des chiffres qui ressemblent à des lettres (« h4te » est « hate »), et à l'intérieur des mots (`blockedTerm`, dans `shared/core/src/engine/names.ts`) : un mot court comme « ass » se trouve aussi dans « classe », il faut les choisir avec soin.
- **Renommer** : un admin cherche un membre (par son nom ou celui de son compagnon) et renomme le membre ou son compagnon. Le membre est prévenu dans son journal. Le nom d'un membre renommé est **imposé** : se reconnecter avec Discord ne le remplace plus, jusqu'à ce qu'un admin « rende le nom Discord » (il revient à la connexion suivante).
- **Journal de modération** : chaque renommage, restitution de nom et changement de la liste est enregistré (qui, quand, avant, après).

## Interactions entre joueurs

- **Caresse d'un visiteur** : bonheur +8 pour le compagnon visité, une fois par jour et par visiteur.
- **Cadeau** : la friandise est donnée au compagnon visité (ses effets, sans le bonus de lien), et l'objet sort du sac du visiteur.
- **Rencontre** : deux promenades qui se chevauchent dans le temps créent une rencontre, 3 au maximum par promenade. Elle est visible au retour et dans le journal des deux joueurs.
