<script lang="ts">
  import {
    ageInDays,
    companionOut,
    dietOf,
    gameHours,
    bedtimeOf,
    isBedtime,
    isNight,
    birthdayToCelebrate,
    dayThemeAt,
    presentReady,
    nextPlayChargeAt,
    PLAY_MIN_ENERGY,
    playChargesLeft,
    type PetState,
    pauseMaxHours,
    praiseReady,
    reconcileReady,
    isSnack,
    SPECIES_LABELS,
    TIRED_ENERGY,
    TRICKS,
    walkEnergyCost,
    WALK_ZONE_IDS,
    WALK_ZONES,
    WEATHER_EFFECTS,
    weatherAt,
    zoneOpenTo,
    isDefiant,
    needsDisciplineHelp,
    bowlCapacityOf,
    trickLevel,
    type ItemId,
    type Illness,
    type TrickId,
  } from '@2tamago/core';
  import type { WalkResponse } from '@2tamago/core/contracts';
  import DaycareOwner from '#lib/components/DaycareOwner.svelte';
  import MissionsCard from '#lib/components/MissionsCard.svelte';
  import CarePicker from '#lib/components/CarePicker.svelte';
  import DoctorVisit from '#lib/components/DoctorVisit.svelte';
  import AdoptForm from '#lib/components/AdoptForm.svelte';
  import Pet3D from '#lib/components/Pet3D.svelte';
  import PetSprite from '#lib/components/PetSprite.svelte';
  import { view3d } from '#lib/view3d.svelte.ts';
  import RoomScene from '#lib/components/RoomScene.svelte';
  import { INTENSITIES, type Intensity } from '#lib/skillcheck.ts';
  import SkillCheck from '#lib/components/SkillCheck.svelte';
  import BoardingStay from '#lib/components/BoardingStay.svelte';
  import RetiredHelper from '#lib/components/RetiredHelper.svelte';
  import RetiredStay from '#lib/components/RetiredStay.svelte';
  import PlayGame from '#lib/components/PlayGame.svelte';
  import StatBar from '#lib/components/StatBar.svelte';
  import { game } from '#lib/game.svelte.ts';
  import { intlTag, t, type MessageKey } from '#lib/i18n/index.svelte.ts';
  import {
    alertLabel,
    formLabel,
    itemLabel,
    moodLabel,
    roman,
    stageLabel,
    temperamentHint,
    temperamentLabel,
    trickLabel,
    walkEventText,
    WEATHER_ICON,
    WISH_ICON,
    wishText,
    THEME_ICON,
    weatherHint,
    weatherLabel,
    zoneHint,
    zoneLabel,
  } from '#lib/texts.ts';

  /** The coins of a zone under today's weather, as the engine rounds them. */
  const coinsWithWeather = (coins: number, percent: number) =>
    Math.round((coins * (100 + percent)) / 100);
  const ZONE_ICONS = { meadow: '🌼', forest: '🌲', beach: '🏖️' } as const;

  let playing = $state(false);
  /** The picker of what to feed or heal with, while open. */
  let picking = $state<'feed' | 'medicine' | null>(null);
  let atDoctor = $state(false);

  /** The panels under the pet: one at a time, so the home screen needs little scrolling. */
  const TABS = ['care', 'missions', 'walk', 'training', 'away'] as const;
  type Tab = (typeof TABS)[number];
  let tab = $state<Tab>('care');
  let tabs = $derived(
    TABS.filter((id) => (id === 'walk' || id === 'training' ? pet?.stage !== 'baby' : true)),
  );
  let activeTab = $derived(tabs.includes(tab) ? tab : 'care');

  /** Swipe left or right on the panels to move to the next or the previous one. */
  function swipe(node: HTMLElement) {
    let x = 0;
    let y = 0;
    const start = (event: TouchEvent) => {
      x = event.touches[0]!.clientX;
      y = event.touches[0]!.clientY;
    };
    const end = (event: TouchEvent) => {
      const dx = event.changedTouches[0]!.clientX - x;
      const dy = event.changedTouches[0]!.clientY - y;
      // A scroll is mostly vertical: only a clear sideways move changes the panel.
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const next = tabs.indexOf(activeTab) + (dx < 0 ? 1 : -1);
      if (next >= 0 && next < tabs.length) tab = tabs[next]!;
    };
    node.addEventListener('touchstart', start, { passive: true });
    node.addEventListener('touchend', end, { passive: true });
    return {
      destroy() {
        node.removeEventListener('touchstart', start);
        node.removeEventListener('touchend', end);
      },
    };
  }
  let walkResult = $state<WalkResponse | null>(null);
  let trick = $state<TrickId>('sit');
  /** The texts of the training efforts (literal keys, so unused ones are caught). */
  const EFFORT_TEXTS = {
    gentle: { label: 'skill.effort_gentle', hint: 'skill.effort_gentle_hint' },
    normal: { label: 'skill.effort_normal', hint: 'skill.effort_normal_hint' },
    intense: { label: 'skill.effort_intense', hint: 'skill.effort_intense_hint' },
  } as const satisfies Record<Intensity, { label: MessageKey; hint: MessageKey }>;
  /** The trick whose skill check is on screen (see `SkillCheck`), if any. */
  let checking = $state<{ trick: TrickId; intensity: Intensity } | null>(null);
  let lastCaress = 0;

  let pet = $derived(game.pet);
  let now = $derived(game.now + game.clockOffset);
  let alive = $derived(pet?.status === 'alive');
  let hatched = $derived(alive && pet?.stage !== 'egg');
  let vacation = $derived(pet?.vacationSince != null);
  /** Out for a walk (once it is over, the pet is home again and only its finds wait to be collected). */
  let away = $derived(!!pet?.outing && now <= pet.outing.endsAt);
  let walkToCollect = $derived(!!pet?.outing && !away);
  let free = $derived(hatched && !away && !vacation);
  let awake = $derived(free && !pet?.asleep);
  let night = $derived(game.rules && pet ? isNight(game.rules, now, pet.stage) : false);
  let bedtime = $derived(game.rules && pet ? bedtimeOf(game.rules, pet.stage) : null);
  let needsLightsOff = $derived(awake && night && !pet?.lightsOff);
  /** The lights may already go off: night, or the hours just before bedtime. */
  let tuckIn = $derived(game.rules && pet ? isBedtime(game.rules, now, pet.stage) : false);
  let bowl = $derived(pet?.bowl ?? 0);
  let theme = $derived(game.rules ? dayThemeAt(game.rules, now) : null);
  let birthday = $derived(
    game.rules && pet && hatched ? birthdayToCelebrate(pet, now, game.rules) : false,
  );
  let present = $derived(game.rules && pet && free ? presentReady(pet, now, game.rules) : false);
  /** What it wishes for, while there is still time to grant it. */
  let wish = $derived(pet?.wish && pet.wish.until > now && !away ? pet.wish : null);
  let disciplineHelp = $derived(
    game.rules && pet ? needsDisciplineHelp(pet, now, game.rules) : false,
  );
  let canReconcile = $derived(game.rules && pet ? reconcileReady(pet, now, game.rules) : false);
  let defiant = $derived(game.rules && pet ? isDefiant(pet, game.rules) : false);
  let bowlMax = $derived(game.rules && pet ? bowlCapacityOf(pet, game.rules) : 2);
  let snacks = $derived(
    (Object.entries(game.inventory) as [ItemId, number][]).filter(
      ([id, n]) => n > 0 && isSnack(id),
    ),
  );
  let playsLeft = $derived(game.rules && pet ? playChargesLeft(pet, now, game.rules) : 0);
  let nextPlayAt = $derived(game.rules && pet ? nextPlayChargeAt(pet, now, game.rules) : null);
  let canPraise = $derived(game.rules && pet ? praiseReady(pet, now, game.rules) : false);
  let praiseAt = $derived(
    game.rules && pet?.lastPraiseAt != null
      ? pet.lastPraiseAt + game.rules.praiseCooldownSeconds * 1000
      : null,
  );
  let timeFormat = $derived(new Intl.DateTimeFormat(intlTag(), { timeStyle: 'short' }));
  let dateFormat = $derived(new Intl.DateTimeFormat(intlTag(), { dateStyle: 'long' }));
  /** When the pet may go on vacation again, if it came back recently (otherwise `null`). */
  let vacationAvailableOn = $derived.by(() => {
    if (!game.rules || pet?.vacationEndedAt == null) return null;
    const date = pet.vacationEndedAt + gameHours(game.rules, game.rules.vacationCooldownHours);
    return date > now ? date : null;
  });
  let vacationEnds = $derived(
    game.rules && pet?.vacationSince != null
      ? pet.vacationSince + gameHours(game.rules, pauseMaxHours(pet, game.rules))
      : null,
  );
  /** The other companion, while it is out: only one walks at a time. */
  let walker = $derived(
    companionOut(
      game.companions
        .filter((c) => c.id !== game.snapshot?.id && c.state.status === 'alive')
        .map((c) => c.state),
      now,
    ),
  );
  let walkLeft = $derived(pet?.outing ? Math.max(0, pet.outing.endsAt - now) : 0);

  function activePauseKey(paused: PetState): MessageKey {
    if (paused.vacationBoarding) return 'home.boarding.active';
    return paused.vacationHost ? 'home.vacation.active_stay' : 'home.vacation.active';
  }

  function caress() {
    const cooldown = (game.rules?.caressCooldownSeconds ?? 15) * 1000;
    if (!awake || Date.now() - lastCaress < cooldown) return;
    lastCaress = Date.now();
    void game.act({ type: 'caress' });
  }

  async function useCare(item: ItemId | undefined) {
    const type = picking;
    picking = null;
    if (type === 'feed') await game.act({ type, item });
    else if (type === 'medicine') await game.act({ type, item });
  }

  async function consult() {
    atDoctor = false;
    await game.act({ type: 'consultation' });
  }

  // The pet may doze off (drowsy, exhausted, bedtime) while the game is open: the game
  // stops, since the server would refuse the play of a sleeping pet.
  $effect(() => {
    if (playing && pet?.asleep) playing = false;
  });

  /** Tells the server first: the pet must not doze off before the game is over. */
  async function startPlay() {
    if (!(await game.act({ type: 'engage' }))) return;
    playing = true;
  }

  async function finishGame(score: number) {
    playing = false;
    if (pet?.asleep) return;
    await game.act({ type: 'play', score });
  }

  async function returnFromWalk() {
    walkResult = await game.returnFromWalk();
  }

  function formatDuration(ms: number): string {
    const s = Math.ceil(ms / 1000);
    return t('duration.min_sec', {
      minutes: Math.floor(s / 60),
      seconds: String(s % 60).padStart(2, '0'),
    });
  }
</script>

{#if !pet || (game.adopting && game.canAdopt)}
  <AdoptForm />
{:else if !alive}
  <div class="card farewell">
    <PetSprite
      species={pet.species}
      stage={pet.stage}
      form={pet.form}
      color={pet.color}
      traits={pet.traits}
      mood={game.mood ?? 'gone'}
      equipped={pet.equipped}
      outfit={pet.outfit}
      size={160}
    />
    {#if pet.status === 'retired'}
      <h2>{t('home.farewell.retired', { name: pet.name })}</h2>
    {:else}
      <h2>{t('home.farewell.left', { name: pet.name })}</h2>
      <p class="muted">{t('home.farewell.left_hint')}</p>
    {/if}
    <p class="muted">{t('home.farewell.album')}</p>
  </div>
  {#if game.canAdopt}<AdoptForm />{/if}
{:else}
  {#if hatched && theme}
    <p class="card theme" title={t(`theme.${theme}.hint`)}>
      {THEME_ICON[theme]} <strong>{t(`theme.${theme}`)}</strong>
      <span class="muted">· {t(`theme.${theme}.hint`)}</span>
    </p>
  {/if}
  {#if birthday || present}
    <section class="card surprise">
      {#if birthday}
        <p>
          🎂 {t('home.birthday', {
            name: pet.name,
            age: game.rules ? ageInDays(pet, now, game.rules) : 0,
          })}
        </p>
        <button
          class="primary"
          disabled={!awake || game.busy}
          onclick={() => game.act({ type: 'celebrate' })}
        >
          {t('action.celebrate')}
        </button>
      {/if}
      {#if present}
        <p>🎁 {t('home.present', { name: pet.name })}</p>
        <button
          class="primary"
          disabled={game.busy}
          onclick={() => game.act({ type: 'takePresent' })}
        >
          {t('action.take_present')}
        </button>
      {/if}
    </section>
  {/if}
  <div class="top" class:with-status={hatched}>
    <section class="card pet">
      <div class="heading">
        <h1>{pet.name}</h1>
        <p class="muted">
          {SPECIES_LABELS[pet.species]} · {stageLabel(pet.stage)}
          {#if pet.form}· {formLabel(pet.form)}{/if}
          · {t('duration.days', { count: game.rules ? ageInDays(pet, now, game.rules) : 0 })}
        </p>
        {#if pet.traits}
          {@const hint = temperamentHint(pet.traits.temperament)}
          <p class="temperament" title={hint}>
            {temperamentLabel(pet.traits.temperament)} <span class="muted">· {hint}</span>
          </p>
        {/if}
        {#if bedtime && hatched}
          <p class="muted bedtime">
            {t('home.bedtime', { start: bedtime.startHour, end: bedtime.endHour })}
          </p>
        {/if}
        <p class="mood">{moodLabel(game.mood ?? 'ok')}</p>
        <div class="alerts">
          {#each game.alerts as alert (alert)}<span class="chip">{alertLabel(alert)}</span>{/each}
          {#if pet.effects?.caffeine}
            <span class="chip">
              {t('home.effect.caffeine', { level: roman(pet.effects.caffeine.level) })}
            </span>
          {/if}
          {#if pet.effects?.fatigue}
            <span class="chip">
              {t('home.effect.fatigue', { level: roman(pet.effects.fatigue.level) })}
            </span>
          {/if}
          {#if needsLightsOff}<span class="chip">{t('home.bedtime_hint')}</span>{/if}
        </div>
      </div>

      {#if walkToCollect}
        <button class="primary" disabled={game.busy} onclick={returnFromWalk}>
          {t('action.collect_walk')}
        </button>
      {/if}

      <div class="scene">
        <RoomScene room={game.room} night={night || pet.asleep}>
          {#if away && pet.outing}
            <p class="away">
              {t('home.away', {
                zone: zoneLabel(pet.outing.zone ?? 'meadow'),
                time: formatDuration(walkLeft),
              })}
            </p>
          {:else if view3d.active && pet.stage !== 'egg'}
            <Pet3D
              species={pet.species}
              stage={pet.stage}
              color={pet.color}
              mood={game.mood ?? 'ok'}
              onfail={() => (view3d.failed = true)}
              oncaress={awake ? caress : undefined}
            />
            <div class="poops" aria-label={t('home.poops', { count: pet.poops })}>
              {#each Array(pet.poops) as _, i (i)}<span>💩</span>{/each}
            </div>
          {:else}
            <PetSprite
              species={pet.species}
              stage={pet.stage}
              form={pet.form}
              color={pet.color}
              traits={pet.traits}
              mood={game.mood ?? 'ok'}
              equipped={pet.equipped}
              outfit={pet.outfit}
              oncaress={awake ? caress : undefined}
            />
            <div class="poops" aria-label={t('home.poops', { count: pet.poops })}>
              {#each Array(pet.poops) as _, i (i)}<span>💩</span>{/each}
            </div>
            {#if wish && !pet.asleep}
              <div class="wish-bubble" title={wishText(wish, pet.name)} aria-hidden="true">
                {WISH_ICON[wish.id]}
              </div>
            {/if}
            {#if pet.stage !== 'egg'}
              <div
                class="bowl"
                class:empty={bowl === 0}
                title={t('home.bowl', { count: bowl, max: bowlMax })}
              >
                🥣<small>{bowl}/{bowlMax}</small>
              </div>
            {/if}
          {/if}
        </RoomScene>
      </div>
      <p class="center"><a href="/room">{t('room.link')}</a></p>
      {#if view3d.available && pet.stage !== 'egg'}
        <label class="view3d">
          <input type="checkbox" checked={view3d.on} onchange={() => view3d.toggle()} />
          {t('home.view3d')}
        </label>
      {/if}
      {#if pet.stage === 'egg'}
        <p class="muted center">{t('home.egg_hint')}</p>
      {:else if awake}
        <p class="muted center">{t('home.caress_tip', { name: pet.name })}</p>
      {/if}
    </section>

    {#if hatched}
      <section class="card status">
        <h3>{t('home.status')}</h3>
        <div class="stats">
          <StatBar icon="🍙" label={t('stat.satiety')} value={pet.stats.satiety} />
          <StatBar icon="😊" label={t('stat.happiness')} value={pet.stats.happiness} />
          <StatBar icon="⚡" label={t('stat.energy')} value={pet.stats.energy} />
          <StatBar icon="🛁" label={t('stat.hygiene')} value={pet.stats.hygiene} />
          <StatBar icon="❤️" label={t('stat.health')} value={pet.stats.health} />
          <StatBar
            icon="🎓"
            label={t('stat.discipline')}
            value={pet.stats.discipline}
            hint={t('stat.discipline.hint')}
          />
          <StatBar icon="💞" label={t('stat.bond')} value={pet.bond} />
        </div>
        {#if defiant}
          <p class="help">🙄 {t('home.defiant_help', { name: pet.name })}</p>
        {/if}
        {#if disciplineHelp}
          <p class="help">
            🎓 {t('home.discipline_help', { name: pet.name })}
            <a href="/guide#discipline">{t('home.discipline_help_link')}</a>
          </p>
        {/if}
        {#if game.rules}
          {@const diet = dietOf(pet, game.rules)}
          <p class="diet" title={t(`diet.${diet}.hint`)}>
            {t('home.diet', { status: t(`diet.${diet}`) })}
            <span class="muted">· {t(`diet.${diet}.hint`)}</span>
          </p>
        {/if}
        {#if game.rules}
          {@const heavy = pet.weight > game.rules.overweightThreshold}
          <p class="diet">
            {t('home.weight', { weight: Math.round(pet.weight) })}
            <span class="muted">· {t(heavy ? 'home.weight.heavy' : 'home.weight.ok')}</span>
          </p>
        {/if}
        {#if pet.sickSince !== null && pet.illness}
          <p class="diet" title={t(`illness.${pet.illness as Illness}.hint`)}>
            {t('home.illness', { illness: t(`illness.${pet.illness as Illness}`) })}
            <span class="muted">· {t(`illness.${pet.illness as Illness}.hint`)}</span>
          </p>
        {/if}
      </section>
    {/if}
  </div>

  {#if hatched}
    <nav class="tabs" aria-label={t('home.tabs')}>
      {#each tabs as id (id)}
        <button
          class:primary={activeTab === id}
          aria-current={activeTab === id ? 'page' : undefined}
          onclick={() => (tab = id)}
        >
          {t(`home.tab.${id}`)}
        </button>
      {/each}
    </nav>
    <div class="panels" use:swipe>
      {#if activeTab === 'care'}
        <section class="card">
          <h3>{t('home.care')}</h3>
          <div class="actions">
            <button disabled={!awake || game.busy} onclick={() => (picking = 'feed')}>
              {t('action.feed')}
            </button>
            <button
              disabled={!free || game.busy || bowl >= bowlMax}
              title={t('home.bowl_hint', { name: pet.name, price: game.rules?.rationPrice ?? 5 })}
              onclick={() => game.act({ type: 'fillBowl' })}
            >
              {t('action.fill_bowl', { count: bowl, max: bowlMax })}
            </button>
            <button
              disabled={!awake || game.busy || playsLeft < 1 || pet.stats.energy < PLAY_MIN_ENERGY}
              onclick={startPlay}
            >
              {t('action.play')} ({playsLeft})
            </button>
            <button disabled={!free || game.busy} onclick={() => game.act({ type: 'clean' })}>
              {t('action.clean')}
            </button>
            {#if pet.sickSince !== null}
              <button disabled={!free || game.busy} onclick={() => (picking = 'medicine')}>
                {t('action.medicine')}
              </button>
              <button disabled={!free || game.busy} onclick={() => (atDoctor = true)}>
                {t('action.doctor')}
              </button>
            {/if}
            {#if pet.asleep}
              <button disabled={!free || game.busy} onclick={() => game.act({ type: 'wake' })}>
                {t('action.wake')}
              </button>
            {:else}
              <button disabled={!awake || game.busy} onclick={() => game.act({ type: 'sleep' })}>
                {t('action.sleep')}
              </button>
            {/if}
            {#if pet.lightsOff}
              <button
                disabled={!free || game.busy}
                onclick={() => game.act({ type: 'lights', on: true })}
              >
                {t('action.lights_on')}
              </button>
            {:else if tuckIn}
              <button
                disabled={!free || game.busy}
                onclick={() => game.act({ type: 'lights', on: false })}
              >
                {t('action.lights_off')}
              </button>
            {/if}
            <button
              disabled={!awake || game.busy || !canPraise}
              onclick={() => game.act({ type: 'praise' })}
            >
              {t('action.praise')}
            </button>
            {#if defiant}
              <button
                class="primary"
                disabled={!awake || game.busy || !canReconcile}
                onclick={() => game.act({ type: 'reconcile' })}
              >
                {t('action.reconcile')}
              </button>
            {/if}
            <button disabled={!awake || game.busy} onclick={() => game.act({ type: 'scold' })}>
              {t('action.scold')}
            </button>
          </div>
          {#if awake && playsLeft < 1 && nextPlayAt}
            <p class="muted">
              {t('home.play_tired', { name: pet.name, time: timeFormat.format(nextPlayAt) })}
            </p>
          {/if}
          {#if awake && playsLeft >= 1 && pet.stats.energy < PLAY_MIN_ENERGY}
            <p class="muted">{t('home.play_no_energy', { name: pet.name })}</p>
          {/if}
          {#if awake && !canPraise && praiseAt}
            <p class="muted">{t('home.praise_wait', { time: timeFormat.format(praiseAt) })}</p>
          {/if}
          {#if awake && pet.tantrumSince !== null}
            <p class="muted">{t('home.scold_tip', { name: pet.name })}</p>
          {/if}
          {#if wish && !pet.asleep}
            <p class="wish">
              💭 {wishText(wish, pet.name)}
              <span class="muted">
                · {t('wish.until', { time: timeFormat.format(wish.until) })}
              </span>
            </p>
          {/if}
          {#if awake && tuckIn && !night && !pet.lightsOff}
            <p class="muted">{t('home.tuck_in_hint', { name: pet.name })}</p>
          {/if}
          {#if bowl === 0 && free}
            <p class="muted">
              {t('home.bowl_hint', { name: pet.name, price: game.rules?.rationPrice ?? 5 })}
            </p>
          {/if}

          {#if snacks.length > 0}
            <h4>{t('home.treats')}</h4>
            <div class="actions">
              {#each snacks as [id, count] (id)}
                <button
                  disabled={!awake || game.busy}
                  onclick={() => game.act({ type: 'treat', item: id })}
                >
                  {itemLabel(id)} ×{count}
                </button>
              {/each}
            </div>
          {/if}
        </section>

        <RetiredHelper {pet} available={free} />
      {:else if activeTab === 'missions'}
        <MissionsCard />
      {:else if activeTab === 'away'}
        <section class="card">
          <h3>{t('home.vacation.title')}</h3>
          {#if vacation && pet.vacationSince != null && vacationEnds !== null}
            <p>
              {t(activePauseKey(pet), {
                name: pet.name,
                since: dateFormat.format(pet.vacationSince),
                until: dateFormat.format(vacationEnds),
              })}
            </p>
            <button
              class="primary"
              disabled={game.busy}
              onclick={() =>
                (!pet.vacationBoarding ||
                  confirm(t('home.boarding.end_confirm', { name: pet.name }))) &&
                game.act({ type: 'endVacation' })}
            >
              {t(pet.vacationBoarding ? 'home.boarding.end' : 'home.vacation.end')}
            </button>
          {:else}
            <p class="muted">
              {t('home.vacation.intro', {
                name: pet.name,
                days: game.rules ? Math.round(game.rules.vacationMaxHours / 24) : 14,
              })}
            </p>
            {#if vacationAvailableOn !== null}
              <p class="muted">
                {t('home.vacation.cooldown', { date: dateFormat.format(vacationAvailableOn) })}
              </p>
            {/if}
            <button
              disabled={!free || game.busy || vacationAvailableOn !== null}
              onclick={() =>
                confirm(t('home.vacation.start_confirm', { name: pet.name })) &&
                game.act({ type: 'startVacation' })}
            >
              {t('home.vacation.start')}
            </button>
            <RetiredStay
              petName={pet.name}
              hours={game.rules?.stayMaxHours ?? 24}
              minHours={game.rules?.stayBonusMinHours ?? 6}
              available={free && vacationAvailableOn === null}
            />
            <BoardingStay petName={pet.name} available={free} />
          {/if}
        </section>

        <DaycareOwner petId={game.snapshot?.id} petName={pet.name} />
      {:else if activeTab === 'walk'}
        {#if walkToCollect}
          <section class="card">
            <h3>{t('home.zones')}</h3>
            <button class="primary" disabled={game.busy} onclick={returnFromWalk}>
              {t('action.collect_walk')}
            </button>
          </section>
        {/if}
        {#if pet.stage !== 'baby' && !pet.outing && game.rules}
          {@const rules = game.rules}
          <section class="card">
            <h3>{t('home.zones')}</h3>
            {#if walker}
              <p class="muted">{t('home.walk_taken', { name: walker.name })}</p>
            {/if}
            <div class="zones">
              {#each WALK_ZONE_IDS as id (id)}
                {@const zone = WALK_ZONES[id]}
                {@const open = zoneOpenTo(zone, pet.stage)}
                {@const weather = weatherAt(rules, now, id)}
                {@const effect = WEATHER_EFFECTS[weather]}
                {@const cost = walkEnergyCost(zone, weather)}
                {@const tired = pet.stats.energy < cost + 5}
                <div class="zone" class:locked={!open}>
                  <span class="zone-icon" aria-hidden="true">{ZONE_ICONS[id]}</span>
                  <div class="zone-text">
                    <strong>{zoneLabel(id)}</strong>
                    <small class="muted">{zoneHint(id)}</small>
                    <small class="weather" title={weatherHint(weather)}>
                      {WEATHER_ICON[weather]}
                      {weatherLabel(weather)} · {weatherHint(weather)}
                    </small>
                    <small class="muted">
                      {#if open}
                        {t('home.zone_duration', {
                          minutes: Math.round(rules.outingHours * zone.durationFactor * 60),
                        })}
                        · {t('home.zone_cost', { energy: cost })}
                        · 🪙 {coinsWithWeather(
                          zone.coins.min,
                          effect.coinsPercent,
                        )}–{coinsWithWeather(zone.coins.max, effect.coinsPercent)}
                      {:else}
                        🔒 {t('home.zone_locked', { stage: stageLabel(zone.minStage) })}
                      {/if}
                    </small>
                  </div>
                  <button
                    disabled={!awake || !open || tired || !!walker || game.busy}
                    onclick={() => game.startWalk(id)}
                  >
                    {t('home.zone_go')}
                  </button>
                </div>
              {/each}
            </div>
          </section>
        {/if}
      {:else if activeTab === 'training'}
        {#if pet.stage !== 'baby'}
          <section class="card">
            <h3>{t('home.training')}</h3>
            <div class="actions">
              <select bind:value={trick} aria-label={t('home.trick_to_learn')}>
                {#each TRICKS as id (id)}
                  <option value={id}>
                    {trickLabel(id)} — {'★'.repeat(trickLevel(pet.tricks[id]))}{'☆'.repeat(
                      3 - trickLevel(pet.tricks[id]),
                    )}
                  </option>
                {/each}
              </select>
              {#each INTENSITIES as intensity (intensity)}
                <button
                  disabled={!awake || game.busy || pet.stats.energy < TIRED_ENERGY}
                  title={t(EFFORT_TEXTS[intensity].hint)}
                  onclick={() => (checking = { trick, intensity })}
                >
                  {t(EFFORT_TEXTS[intensity].label)}
                </button>
              {/each}
            </div>
            {#if awake && pet.stats.energy < TIRED_ENERGY}
              <p class="muted">{t('home.train_no_energy', { name: pet.name })}</p>
            {/if}
          </section>
        {/if}
      {/if}
    </div>
  {/if}
{/if}

{#if checking && pet}
  <SkillCheck
    trick={checking.trick}
    level={trickLevel(pet.tricks[checking.trick])}
    intensity={checking.intensity}
    oncancel={() => (checking = null)}
    ondone={(check) => {
      const { trick: id, intensity } = checking!;
      checking = null;
      void game.act({ type: 'train', trick: id, check, intensity });
    }}
  />
{/if}

{#if picking}
  <CarePicker kind={picking} onpick={useCare} onclose={() => (picking = null)} />
{/if}

{#if atDoctor && pet?.sickSince != null}
  <DoctorVisit onconfirm={consult} onclose={() => (atDoctor = false)} />
{/if}

{#if playing && pet}
  <PlayGame name={pet.name} onfinish={finishGame} oncancel={() => (playing = false)} />
{/if}

{#if walkResult}
  <div class="backdrop">
    <div class="card dialog">
      <h2>{t('walk.title')}</h2>
      <p class="muted">
        {ZONE_ICONS[walkResult.zone]}
        {t('walk.zone', { zone: zoneLabel(walkResult.zone) })}
      </p>
      <p class="muted">
        {WEATHER_ICON[walkResult.weather]}
        {t('walk.weather', { weather: weatherLabel(walkResult.weather) })}
      </p>
      <p class="story">{walkEventText(walkResult.walkEvent.walk, pet?.name ?? '')}</p>
      <p>{t('walk.coins_found', { count: walkResult.found.coins })}</p>
      {#each walkResult.found.items as item, i (i)}<p>🎁 {itemLabel(item)}</p>{/each}
      {#if walkResult.encounters.length > 0}
        <h3>{t('walk.encounters')}</h3>
        <div class="met">
          {#each walkResult.encounters as friend (friend.petId)}
            <a href="/village/{friend.petId}">
              <PetSprite
                species={friend.species}
                stage="child"
                form={null}
                color={friend.color}
                mood="happy"
                size={80}
              />
              {friend.name}<br /><small class="muted">{friend.ownerName}</small>
            </a>
          {/each}
        </div>
      {:else}
        <p class="muted">{t('walk.nobody')}</p>
      {/if}
      <p><a href="/walks" onclick={() => (walkResult = null)}>{t('rpg.walks.open')}</a></p>
      <button class="primary" onclick={() => (walkResult = null)}>{t('walk.ok')}</button>
    </div>
  </div>
{/if}

<style>
  .view3d {
    display: block;
    margin-top: 0.5rem;
    text-align: center;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .help {
    padding: 0.5rem 0.8rem;
    border-radius: var(--radius-md);
    background: rgb(var(--accent-rgb) / 0.1);
  }
  .tabs {
    display: flex;
    gap: 0.4rem;
    overflow-x: auto;
    margin-bottom: 0.8rem;
    scrollbar-width: none;
  }
  .tabs button {
    flex: 1 0 auto;
  }
  /* Phones: the pet stays in view, the panel under it changes (no long page to scroll). */
  @media (max-width: 51.99rem) {
    .scene {
      max-width: min(26rem, 45vh);
    }
    .tabs {
      position: sticky;
      top: 0;
      z-index: 2;
      padding: 0.3rem 0;
      background: var(--bg, inherit);
    }
  }
  .zones {
    display: grid;
    gap: 0.6rem;
  }
  .zone {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    padding: 0.6rem 0.8rem;
    border-radius: var(--radius-md);
    background: var(--surface-2);
  }
  .zone.locked {
    opacity: 0.65;
  }
  .weather {
    color: var(--text);
  }
  .zone-icon {
    font-size: 1.8rem;
  }
  .zone-text {
    display: grid;
    gap: 0.1rem;
    flex: 1;
  }

  section {
    margin-bottom: 1rem;
  }
  /* Desktop: the status sits to the right of the pet, so the care actions stay in view. */
  @media (min-width: 52rem) {
    .top.with-status {
      display: grid;
      grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
      gap: 1rem;
      align-items: start;
    }
  }
  .pet {
    text-align: center;
  }
  .heading h1 {
    margin-bottom: 0;
  }
  .heading p {
    margin: 0.2rem 0;
  }
  .mood {
    font-weight: bold;
  }
  .temperament {
    margin: 0.2rem 0 0;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--accent);
  }
  .bedtime {
    font-size: 0.85rem;
  }
  .alerts {
    display: flex;
    gap: 0.4rem;
    justify-content: center;
    flex-wrap: wrap;
    min-height: 1.6rem;
  }
  .chip {
    font-size: 0.8rem;
    padding: 0.1rem 0.6rem;
    border-radius: 999px;
    background: var(--warn);
    color: var(--warn-text);
    font-weight: 600;
  }
  .scene {
    margin: 1rem auto 0;
    max-width: 26rem;
  }
  .poops {
    position: absolute;
    bottom: 0.5rem;
    right: 0.8rem;
    font-size: 1.6rem;
  }
  .theme {
    margin-bottom: 1rem;
    text-align: center;
  }
  .surprise {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.6rem 1rem;
    text-align: center;
  }
  .surprise p {
    margin: 0;
    font-weight: 600;
  }
  .wish-bubble {
    position: absolute;
    top: 0.6rem;
    right: 18%;
    font-size: 1.6rem;
    background: var(--surface);
    border-radius: 999px;
    padding: 0.15rem 0.5rem;
    box-shadow: 0 2px 6px rgb(0 0 0 / 0.15);
    animation: bob 2.4s ease-in-out infinite;
  }
  @keyframes bob {
    50% {
      transform: translateY(-4px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .wish-bubble {
      animation: none;
    }
  }
  .wish {
    font-weight: 600;
  }
  .bowl {
    position: absolute;
    bottom: 0.5rem;
    left: 0.8rem;
    font-size: 1.4rem;
    display: flex;
    align-items: flex-end;
    gap: 0.15rem;
  }
  .bowl small {
    font-size: 0.7rem;
    color: var(--text);
  }
  .bowl.empty {
    opacity: 0.45;
  }
  .away {
    font-size: 1.1rem;
  }
  .center {
    text-align: center;
  }
  .stats {
    display: grid;
    gap: 0.4rem;
  }
  .diet {
    margin: 0.8rem 0 0;
    font-size: 0.9rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  h4 {
    margin: 1rem 0 0.5rem;
  }
  .farewell {
    text-align: center;
    margin-bottom: 1rem;
  }
  .met {
    display: flex;
    gap: 1rem;
    justify-content: center;
    margin-bottom: 1rem;
  }
  .met a {
    color: var(--text);
    text-decoration: none;
  }
</style>
