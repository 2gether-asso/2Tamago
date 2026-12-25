import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { gameHours, RETIRED_TALE_IDS, RPG_STATS, withRules } from '@2tamago/core';
import type { RetiredChatResponse, RetiredPet } from '@2tamago/core/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Clock } from '../src/common/clock.js';
import { AppConfig } from '../src/config/app-config.js';
import { setupApp } from '../src/setup-app.js';

class FakeClock extends Clock {
  time = Date.UTC(2026, 10, 9, 9);
  override now() {
    return this.time;
  }
  advance(ms: number) {
    this.time += ms;
  }
}

const rules = withRules();
const hours = (n: number) => n * 3_600_000;
type Agent = ReturnType<typeof request.agent>;

describe('Retirement home (e2e)', () => {
  let app: INestApplication<App>;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AppConfig)
      .useValue(
        new AppConfig({
          DATABASE_URL: 'memory://',
          AUTH_DEV_LOGIN: 'true',
          GAME_DEPARTURE: 'false',
        }),
      )
      .overrideProvider(Clock)
      .useValue(clock)
      .compile();
    app = setupApp(moduleRef.createNestApplication());
    await app.init();
  });
  afterEach(async () => {
    await app.close();
  });

  async function signIn(name: string): Promise<Agent> {
    const agent = request.agent(app.getHttpServer());
    const { body } = await agent.post('/api/auth/dev-login').send({ name }).expect(200);
    agent.set('Authorization', `Bearer ${body.access_token}`);
    return agent;
  }

  it('lists the retired companions of every member, and only them', async () => {
    const alice = await signIn('Alice');
    const bob = await signIn('Bob');
    await alice.post('/api/pet').send({ name: 'Pompon', species: 'mochi', color: 42 }).expect(201);
    await bob.post('/api/pet').send({ name: 'Bobo', species: 'mochi', color: 7 }).expect(201);
    expect((await bob.get('/api/village/retired').expect(200)).body).toEqual([]);

    clock.advance(gameHours(rules, 800));
    await alice.post('/api/pet/actions').send({ type: 'retire' }).expect(201);

    for (const viewer of [alice, bob]) {
      const retired: RetiredPet[] = (await viewer.get('/api/village/retired').expect(200)).body;
      expect(retired).toHaveLength(1);
      expect(retired[0]).toMatchObject({
        name: 'Pompon',
        ownerName: 'Alice',
        species: 'mochi',
        mine: viewer === alice,
      });
      expect(retired[0]!.endedAt).toBe(clock.time);
      // The character sheet and the tricks, without the live needs or the walk history.
      expect(Object.keys(retired[0]!.sheet).sort()).toEqual(['level', 'stats']);
      expect(Object.keys(retired[0]!.sheet.stats).sort()).toEqual([...RPG_STATS].sort());
      expect(retired[0]!.tricks).toEqual(expect.any(Object));
      expect(retired[0]).not.toHaveProperty('state');
    }
    // Retired companions are not in the lively part of the village.
    const village: { name: string }[] = (await alice.get('/api/village').expect(200)).body;
    expect(village.map((p) => p.name)).toEqual(['Bobo']);
  });

  it('searches by companion or owner name, accents ignored, and flags the viewer’s own', async () => {
    const alice = await signIn('Éléonore');
    const bob = await signIn('Bob');
    await alice.post('/api/pet').send({ name: 'Pompon', species: 'mochi', color: 42 }).expect(201);
    await bob.post('/api/pet').send({ name: 'Bobo', species: 'mochi', color: 7 }).expect(201);
    clock.advance(gameHours(rules, 800));
    await alice.post('/api/pet/actions').send({ type: 'retire' }).expect(201);
    await bob.post('/api/pet/actions').send({ type: 'retire' }).expect(201);

    const search = async (viewer: Agent, q: string): Promise<RetiredPet[]> =>
      (await viewer.get('/api/village/retired').query({ q }).expect(200)).body;
    expect((await search(bob, 'eleonore')).map((p) => [p.name, p.mine])).toEqual([
      ['Pompon', false],
    ]);
    expect((await search(bob, 'BOB')).map((p) => [p.name, p.mine])).toEqual([['Bobo', true]]);
    expect(await search(bob, 'nobody')).toEqual([]);
    expect(await search(bob, '')).toHaveLength(2);
  });

  it('lets a visitor talk to someone else’s retired companion once a day, for a few coins', async () => {
    const alice = await signIn('Alice');
    const bob = await signIn('Bob');
    await alice.post('/api/pet').send({ name: 'Pompon', species: 'mochi', color: 42 }).expect(201);
    clock.advance(gameHours(rules, 800));
    await alice.post('/api/pet/actions').send({ type: 'retire' }).expect(201);
    const [pompon] = (await bob.get('/api/village/retired').expect(200)).body as RetiredPet[];
    expect(pompon!.chattedToday).toBe(false);
    const coinsBefore = (await bob.get('/api/me').expect(200)).body.player.coins;

    // Its own owner does not need to ask: the chat is for the others.
    expect((await alice.post(`/api/village/${pompon!.petId}/chat`).expect(403)).body.code).toBe(
      'own_pet',
    );

    const chat: RetiredChatResponse = (
      await bob.post(`/api/village/${pompon!.petId}/chat`).expect(200)
    ).body;
    expect(RETIRED_TALE_IDS).toContain(chat.tale.id);
    expect(chat.coins).toBe(coinsBefore + rules.retiredChatCoins);
    expect((await bob.get('/api/village/retired').expect(200)).body[0].chattedToday).toBe(true);
    expect((await bob.post(`/api/village/${pompon!.petId}/chat`).expect(409)).body.code).toBe(
      'already_chatted',
    );

    // The owner is told in the feed, and the next day it can be talked to again.
    const feed: { kind: string }[] = (await alice.get('/api/activity').expect(200)).body;
    expect(feed.map((entry) => entry.kind)).toContain('retired_chat');
    clock.advance(hours(24));
    await bob.post(`/api/village/${pompon!.petId}/chat`).expect(200);
  });
});
