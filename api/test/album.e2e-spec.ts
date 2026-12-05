import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { gameHours, withRules } from '@2tamago/core';
import type { AlbumEntry, MeResponse } from '@2tamago/core/contracts';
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
type Agent = ReturnType<typeof request.agent>;

describe('Album: cuddling retired companions (e2e)', () => {
  let app: INestApplication<App>;
  let clock: FakeClock;

  beforeEach(async () => {
    await start();
  });

  async function start(env: Record<string, string> = {}) {
    clock = new FakeClock();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AppConfig)
      .useValue(
        new AppConfig({
          DATABASE_URL: 'memory://',
          AUTH_DEV_LOGIN: 'true',
          // Nobody looks after the companions while the clock jumps: they stay unless a test says so.
          GAME_DEPARTURE: 'false',
          ...env,
        }),
      )
      .overrideProvider(Clock)
      .useValue(clock)
      .compile();
    app = setupApp(moduleRef.createNestApplication());
    await app.init();
  }
  afterEach(async () => {
    await app.close();
  });

  async function signIn(name: string): Promise<Agent> {
    const agent = request.agent(app.getHttpServer());
    const { body } = await agent.post('/api/auth/dev-login').send({ name }).expect(200);
    agent.set('Authorization', `Bearer ${body.access_token}`);
    return agent;
  }
  const me = async (agent: Agent): Promise<MeResponse> =>
    (await agent.get('/api/me').expect(200)).body;
  const adopt = (agent: Agent, name: string) =>
    agent.post('/api/pet').send({ name, species: 'mochi', color: 42 });
  /** Grows the companion old (the clock jumps over its whole life). */
  async function grow(agent: Agent) {
    clock.advance(gameHours(rules, 400));
    const pet = (await me(agent)).pet!.state;
    expect(pet.stage).toBe('elder');
    return pet;
  }

  const album = async (agent: Agent): Promise<AlbumEntry[]> =>
    (await agent.get('/api/album').expect(200)).body;

  it('lets the owner cuddle a retired companion once a day', async () => {
    const alice = await signIn('Alice');
    const bob = await signIn('Bob');
    await adopt(alice, 'Pompon').expect(201);
    expect((await album(alice))[0]).toMatchObject({ cuddles: 0, cuddleToday: false });
    // Only a retired companion can be cuddled: this one is still with us.
    const petId = (await album(alice))[0]!.petId;
    await alice.post(`/api/album/${petId}/cuddle`).expect(404);

    await grow(alice);
    await alice.post('/api/pet/actions').send({ type: 'retire' }).expect(201);
    await bob.post(`/api/album/${petId}/cuddle`).expect(404);
    await alice.post(`/api/album/${petId}/cuddle`).expect(204);
    const twice = await alice.post(`/api/album/${petId}/cuddle`).expect(409);
    expect(twice.body.code).toBe('already_cuddled');
    expect((await album(alice))[0]).toMatchObject({ cuddles: 1, cuddleToday: true });

    clock.advance(gameHours(rules, 24));
    await alice.post(`/api/album/${petId}/cuddle`).expect(204);
    expect((await album(alice))[0]).toMatchObject({ cuddles: 2 });
  });
});
