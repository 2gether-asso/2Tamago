# TODO: gameplay, fun and balance

Working notes (English, like the code). The design is a mix of Tamagotchi (care loop), Sims
(needs, moods, wants) and Nintendogs (affection, tricks, walks, presents). The target player
checks in 3 or 4 times a day for a few minutes: care should feel like play, not chores, and
missing a notification should never ruin a pet.

## Now: watch the balance with real players (feature pause, restarting)

The feedback batch of issues 178 to 194 added a lot of gameplay at once (see "Done"). Pause new
gameplay again until players have lived with it for a few days. The admin overview (`/admin`)
answers these questions; tune `GameRules` from the admin screen if needed.

- [ ] Do cared-for pets avoid the Rascal form? (target: under 15% of well-cared adults)
- [ ] Do players get sick less? (target: about 1 illness per pet every 10 game days)
- [ ] Are wishes granted, or ignored as noise? (target: over 40% granted)
- [ ] Do players finish their daily missions? Is one mission always skipped?
- [ ] Which need causes most care mistakes?

To watch after the 178-194 batch:

- [ ] Economy: with rations at 5 coins, can players still feed a pet? Check the "cannot afford a
      ration" count and the wealth spread in the admin statistics. Retune `rationPrice`,
      `wealthTaxThreshold` and `wealthTaxRate` if the Gini climbs or many players are broke.
- [ ] Lifespan: stages are about 60% longer and vary per pet (`lifespanSpread`). Do pets still
      reach the elder stage before players lose interest?
- [ ] Maturity: do discipline and bond fray too fast for the young (`frayByStage`)? Are adults
      calm enough, and how many end up defiant (bond under `defiantBond`)? Does "make peace"
      get used?
- [ ] Training skill check: is it too hard on mastered tricks (`skillcheck.ts` target widths)?
- [ ] Caffeine: are coffee and energy drinks bought, and is the crash a fair price?
- [ ] Walks: do players open the walk book? Are the two quests finished?

## Not verified yet

- [ ] The new screens have only been checked by types, lint and unit tests, never in a browser:
      home panels and swipe, skill check, search dialog (Ctrl+K), walk book, guide, the 3D
      companion (WebGL: sizes, species parts, fallback to the sprite). Browser tests only in CI.
- [ ] `web/e2e/daily-life.spec.ts` now opens the Missions tab first; only type-checked.

- [ ] Install the app on Android and on iPhone: install prompt, notifications from the installed
      app, and a new deployment replacing the cached shell.
- [ ] Browser test `web/e2e/daily-life.spec.ts` has only run in CI (Chromium system libraries are
      missing in the dev container).

## Done

- Balance (PR #53): tantrums wait 3 h, training builds discipline, caress bond capped per day,
  full bath, metabolism, early tuck-in, softer boredom. Pinned by
  `shared/core/test/balance.spec.ts`. Simulated illnesses for 2-visit players: ~7 → ~1 per 10
  days; a perfectly cared-for pet no longer becomes a Rascal.
- Fun (PR #53): food bowl, wishes, daily missions and their present, themed days, birthdays,
  pet presents, good-news push notifications.
- Installable app (PR #54): manifest, icons, app shell cache, install invitation, app badge.
- Longer sessions (PR #55): sessions learn the networks they keep using; 30 days idle, 90 max.

## Done: feedback batch (issues 178-194)

One branch per issue, merged in order. Details in `docs/FEATURES.md` and `docs/GAME_DESIGN.md`.

- Lifespan and per-pet longevity; stay with a retired companion cheers the pet up.
- Coffee and energy drinks, with the first timed effects (caffeine, fatigue).
- Home screen in swipeable panels; opt-in 3D companion with three.js (`docs/UI_MOBILE_3D.md`).
- Economy: 5-coin rations, wealth tax, wealth spread in the admin statistics.
- Navigation (section highlight, back link), global search (Ctrl+K), guide page.
- Mini-games: echo and tickle (play), change-making and counting (work).
- Walks: 7 events, the bottle quest, a walk book page (`docs/WALKS.md`).
- Training skill check; discipline help; fraying and consolidation (`maturity.ts`); defiant
  adults and "make peace".
- Review pass: lint fixes, one shared search normaliser, throttled search endpoint.

## Ideas parked (after the pause)

- [ ] Room decor with passive effects (cushion: better naps, fishbowl: slower boredom). Builds on
      the room and the shop; gives coins a use. Best next candidate.
- [ ] Shared custody and playdates between two pets (social; needs pet-to-pet interactions).
- [ ] 3D companion: accessories, coat patterns and evolution forms (today a plain parametric
      model), reactions to actions, then use it outside the home screen.
- [ ] More ways to be defiant (refuse to eat, leave on a walk uninvited) and more ways to bond.
- [ ] More effects on the timed-effects framework (joy after a wish, depression when neglected).
- [ ] Split `web/src/routes/+page.svelte` (about 900 lines) into one component per panel.
- [ ] Admin statistics: move the sums into SQL once the community outgrows a few hundred players
      (they load every companion today, twice).
- [ ] Fetch mini-game: throw a ball by swiping (self-contained, mostly web).
- [ ] Name recognition / voice commands (Nintendogs). Risky: speech recognition is uneven across
      browsers, especially on iPhone.
