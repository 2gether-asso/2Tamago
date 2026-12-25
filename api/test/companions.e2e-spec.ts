import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createPet, gameHours, withRules, type PetState } from '@2tamago/core';
import type { MeResponse, PushPayload } from '@2tamago/core/contracts';
import { getDrizzleToken } from '@nestjs/drizzle';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Clock } from '../src/common/clock.js';
import { AppConfig } from '../src/config/app-config.js';
import type { Database } from '../src/database/database.js';
import { players, pets, walks } from '../src/database/schema.js';
import { PushNotifier } from '../src/push/push-notifier.service.js';
import { PushSender, type PushResult, type PushTarget } from '../src/push/push-sender.js';
import { setupApp } from '../src/setup-app.js';

class FakeClock extends Clock {
  time = Date.UTC(2026, 10, 7, 9);
  override now() {
    return this.time;
  }
  advance(ms: number) {
    this.time += ms;
  }
}

class FakeSender extends PushSender {
  enabled = true;
  sent: PushPayload[] = [];
  override async send(_target: PushTarget, payload: PushPayload): Promise<PushResult> {
    this.sent.push(payload);
    return 'sent';
  }
}

const rules = withRules();
const hours = (h: number) => gameHours(rules, h);

describe('Two companions of one player (e2e)', () => {
  let app: INestApplication<App>;
  let clock: FakeClock;
  let sender: FakeSender;
  let db: Database;

  beforeEach(async () => {
    clock = new FakeClock();
    sender = new FakeSender();
    const env = {
      DATABASE_URL: 'memory://',
      AUTH_DEV_LOGIN: 'true',
      ADMIN_DISCORD_IDS: 'dev:root',
      VAPID_PUBLIC_KEY: 'public-key',
      VAPID_PRIVATE_KEY: 'private-key',
    };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AppConfig)
      .useValue(new AppConfig(env))
      .overrideProvider(Clock)
      .useValue(clock)
      .overrideProvider(PushSender)
      .useValue(sender)
      .compile();
    app = setupApp(moduleRef.createNestApplication());
    await app.init();
    db = app.get<Database>(getDrizzleToken());
  });

  afterEach(async () => {
    await app.close();
  });

  async function signIn(name: string) {
    const agent = request.agent(app.getHttpServer());
    const { body } = await agent.post('/api/auth/dev-login').send({ name }).expect(200);
    agent.set('Authorization', `Bearer ${body.access_token}`);
    const me = (await agent.get('/api/me').expect(200)).body as MeResponse;
    return { agent, id: me.player.id };
  }

  /** A companion put straight into a place, already hatched. */
  async function place(ownerId: string, slot: number, name: string, satiety = 100) {
    const state = createPet({ name, species: 'mochi', color: 0, seed: 1, now: clock.now() }, rules);
    state.stage = 'child';
    state.stats.satiety = satiety;
    const [row] = await db
      .insert(pets)
      .values({ ownerId, slot, status: 'alive', state })
      .returning({ id: pets.id });
    return row!.id;
  }

  type Agent = ReturnType<typeof request.agent>;
  const me = async (agent: Agent) => (await agent.get('/api/me').expect(200)).body as MeResponse;
  const code = async (call: request.Test) => (await call).body.code as string;
  const adopt = (agent: Agent, name: string) =>
    agent.post('/api/pet').send({ name, species: 'mochi', color: 42 });
  const act = (agent: Agent, body: object, petId?: string) =>
    agent
      .post('/api/pet/actions')
      .query(petId ? { pet: petId } : {})
      .send(body);

  /** Changes the stored state of a pet, as time or play would. */
  async function change(petId: string, patch: Partial<PetState>) {
    const [row] = await db.select().from(pets).where(eq(pets.id, petId));
    const state = { ...row!.state, ...patch };
    await db.update(pets).set({ state, status: state.status }).where(eq(pets.id, petId));
  }

  async function openSecondPlace() {
    const root = await signIn('Root');
    await root.agent.put('/api/admin/rules').send({ secondPetEnabled: true }).expect(200);
    return root.agent;
  }

  /** A player with an adult, the second nest, and two companions. */
  async function raiseTwo(name = 'Alice') {
    const root = await openSecondPlace();
    const player = await signIn(name);
    const first = await place(player.id, 1, 'Un');
    await change(first, { stage: 'adult' });
    await db.update(players).set({ coins: 1000 }).where(eq(players.id, player.id));
    await player.agent.post('/api/shop/buy').send({ item: 'second_nest', quantity: 1 }).expect(200);
    const second = (await adopt(player.agent, 'Deux').expect(201)).body.id as string;
    await change(second, { stage: 'child', simulatedAt: clock.now() });
    return { ...player, root, first, second };
  }

  const buyNest = (agent: Agent) =>
    agent.post('/api/shop/buy').send({ item: 'second_nest', quantity: 1 });

  it('sells the second nest only while the rule allows it, to who raised an adult', async () => {
    const alice = await signIn('Alice');
    await db.update(players).set({ coins: 1000 }).where(eq(players.id, alice.id));
    const first = await place(alice.id, 1, 'Un');
    const root = await openSecondPlace();
    await root.put('/api/admin/rules').send({ secondPetEnabled: false }).expect(200);
    expect(await code(buyNest(alice.agent))).toBe('not_for_sale');
    await openSecondPlace();
    expect(await code(buyNest(alice.agent))).toBe('second_pet_locked');
    expect(await me(alice.agent)).toMatchObject({ places: 1, secondPlaceUnlocked: false });
    expect(await code(adopt(alice.agent, 'Deux'))).toBe('already_has_pet');

    await change(first, { stage: 'adult' });
    expect((await me(alice.agent)).secondPlaceUnlocked).toBe(true);
    await buyNest(alice.agent).expect(200);
    expect((await me(alice.agent)).places).toBe(2);
  });

  it('raises two, told apart by their names and their places', async () => {
    const alice = await raiseTwo();
    const mine = await me(alice.agent);
    expect(mine.pets.map((pet) => pet.state.name)).toEqual(['Un', 'Deux']);
    expect(mine.pet?.id).toBe(alice.first);
    expect(await code(adopt(alice.agent, 'Trois'))).toBe('already_has_pet');

    // The second one is gone: its place shows the farewell, then takes the next egg.
    await change(alice.second, { status: 'gone', endedAt: clock.now() });
    expect((await me(alice.agent)).pets.map((pet) => pet.state.status)).toEqual(['alive', 'gone']);
    expect(await code(adopt(alice.agent, 'un'))).toBe('same_name');
    const next = (await adopt(alice.agent, 'Trois').expect(201)).body.id as string;
    expect((await me(alice.agent)).pets.map((pet) => pet.id)).toEqual([alice.first, next]);
  });

  it('keeps the second companion when the rule is turned off, without a new one', async () => {
    const alice = await raiseTwo();
    await alice.root.put('/api/admin/rules').send({ secondPetEnabled: false }).expect(200);
    expect((await me(alice.agent)).pets).toHaveLength(2);
    await act(alice.agent, { type: 'clean' }, alice.second).expect(201);
    await change(alice.first, { status: 'gone', endedAt: clock.now() });
    expect(await code(adopt(alice.agent, 'Trois'))).toBe('already_has_pet');
  });

  it('acts on the named companion, and on no one else’s', async () => {
    const alice = await raiseTwo();
    const { body } = await act(alice.agent, { type: 'clean' }, alice.second).expect(201);
    expect(body.pet.id).toBe(alice.second);
    const bob = await signIn('Bob');
    await place(bob.id, 1, 'Caillou');
    await act(bob.agent, { type: 'clean' }, alice.second).expect(404);
    await act(alice.agent, { type: 'clean' }, 'nope').expect(400);
    // Stale clients name no pet: the first place.
    expect((await act(alice.agent, { type: 'clean' }).expect(201)).body.pet.id).toBe(alice.first);
  });

  it('lets one companion out at a time', async () => {
    const alice = await raiseTwo();
    const walk = (petId: string) =>
      alice.agent.post('/api/pet/walk').query({ pet: petId }).send({ zone: 'meadow' });
    await walk(alice.second).expect(200);
    expect(await code(walk(alice.first))).toBe('already_walking');
    clock.advance(hours(1));
    await walk(alice.first).expect(200);
    await alice.agent.post('/api/pet/walk/return').query({ pet: alice.second }).expect(200);
  });

  it('lets a retired companion help only one of them', async () => {
    const alice = await raiseTwo();
    const state = createPet({ name: 'Ancien', species: 'mochi', color: 0, now: T0() }, rules);
    const [host] = await db
      .insert(pets)
      .values({ ownerId: alice.id, status: 'retired', state: { ...state, status: 'retired' } })
      .returning({ id: pets.id });
    const help = (petId: string) =>
      act(alice.agent, { type: 'inviteHelper', host: host!.id }, petId);
    await help(alice.first).expect(201);
    expect(await code(help(alice.second))).toBe('helper_busy');
  });

  it('keeps the beauty entry on one companion for the week, but not the tricks one', async () => {
    const alice = await raiseTwo();
    const enter = (kind: string, petId: string) =>
      alice.agent.post('/api/contests/enter').query({ pet: petId }).send({ kind });
    await enter('beauty', alice.first).expect(200);
    expect(await code(enter('beauty', alice.second))).toBe('already_entered');
    await change(alice.first, { tricks: { ...(await stateOf(alice.first)).tricks, sit: 100 } });
    await change(alice.second, { tricks: { ...(await stateOf(alice.second)).tricks, sit: 60 } });
    await enter('tricks', alice.first).expect(200);
    const board = (await enter('tricks', alice.second).expect(200)).body;
    expect(board.mine.petId).toBe(alice.second);
    // A companion that is gone leaves its entry to the other.
    await change(alice.first, { status: 'gone', endedAt: clock.now() });
    await enter('beauty', alice.second).expect(200);
  });

  it('entrusts each companion, and shows both on the profile', async () => {
    const alice = await raiseTwo();
    const bob = await signIn('Bob');
    const invite = (petId: string) =>
      alice.agent.post('/api/daycare').query({ pet: petId }).send({ caretakerId: bob.id });
    await invite(alice.second).expect(201);
    await invite(alice.first).expect(201);
    const daycare = (await alice.agent.get('/api/daycare').expect(200)).body;
    expect(daycare.entrustedAll.map((stay: { petId: string }) => stay.petId)).toEqual([
      alice.first,
      alice.second,
    ]);
    expect(daycare.entrusted.petId).toBe(alice.first);
    const profile = (await bob.agent.get(`/api/players/${alice.id}`).expect(200)).body;
    expect(profile.pets.map((pet: { id: string }) => pet.id)).toEqual([alice.first, alice.second]);
    expect(profile.pet.id).toBe(alice.first);
  });

  it('pays one pet job per player, by the chosen companion', async () => {
    const alice = await raiseTwo();
    const { body } = await alice.agent
      .post('/api/work/pet')
      .query({ pet: alice.second })
      .expect(200);
    expect(body.pet.id).toBe(alice.second);
    expect(await code(alice.agent.post('/api/work/pet').query({ pet: alice.first }))).toBe(
      'work_cooldown',
    );
  });

  const T0 = () => clock.now() - hours(100);
  const stateOf = async (petId: string) =>
    (await db.select().from(pets).where(eq(pets.id, petId)))[0]!.state;

  it('allows one living companion per place', async () => {
    const alice = await signIn('Alice');
    await place(alice.id, 1, 'Un');
    await expect(place(alice.id, 1, 'Deux')).rejects.toThrow();
    await place(alice.id, 2, 'Deux');
  });

  it('acts on the companion of the first place, whichever is the newest', async () => {
    const alice = await signIn('Alice');
    await place(alice.id, 1, 'Un', 30);
    await place(alice.id, 2, 'Deux', 30);
    const me = (await alice.agent.get('/api/me').expect(200)).body as MeResponse;
    expect(me.pet?.state.name).toBe('Un');
    const { body } = await alice.agent.post('/api/pet/actions').send({ type: 'feed' }).expect(201);
    expect(body.pet.state.name).toBe('Un');
  });

  it('keeps the alerts of each companion apart: none is sent twice', async () => {
    const alice = await signIn('Alice');
    await alice.agent
      .put('/api/push/subscription')
      .send({
        endpoint: 'https://fcm.googleapis.com/fcm/send/alice',
        keys: { p256dh: 'p256dh-key', auth: 'auth-secret' },
        locale: 'fr',
      })
      .expect(204);
    const starving = await place(alice.id, 1, 'Affamé', 10);
    await place(alice.id, 2, 'Repu');
    const notifier = app.get(PushNotifier);
    for (let check = 0; check < 3; check++) await notifier.check();
    const hungry = () => sender.sent.filter((message) => message.kind === 'hungry');
    expect(hungry().map((message) => message.petName)).toEqual(['Affamé']);
    // Named, since its owner has two: their notifications do not replace each other.
    expect(hungry()[0]!.petId).toBe(starving);
  });

  it('does not let two companions of one owner meet on walks', async () => {
    const alice = await signIn('Alice');
    await place(alice.id, 1, 'Un');
    const second = await place(alice.id, 2, 'Deux');
    // The second one is out over the same hours.
    await db.insert(walks).values({
      petId: second,
      startedAt: new Date(clock.now()),
      endsAt: new Date(clock.now() + hours(1)),
    });
    await alice.agent.post('/api/pet/walk').send({ zone: 'meadow' }).expect(200);
    clock.advance(hours(1));
    const { body } = await alice.agent.post('/api/pet/walk/return').expect(200);
    expect(body.encounters).toEqual([]);
  });
});
