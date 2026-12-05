import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { gameHours, withRules } from '@2tamago/core';
import type { DepartureTicket } from '@2tamago/core/contracts';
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

describe('Airport (e2e)', () => {
  let app: INestApplication<App>;
  let clock: FakeClock;

  beforeEach(async () => {
    clock = new FakeClock();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AppConfig)
      .useValue(new AppConfig({ DATABASE_URL: 'memory://', AUTH_DEV_LOGIN: 'true' }))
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

  it('keeps a receipt for companions who left, without their look, and only them', async () => {
    const alice = await signIn('Éléonore');
    const bob = await signIn('Bob');
    await alice.post('/api/pet').send({ name: 'Caillou', species: 'mochi', color: 42 }).expect(201);
    await bob.post('/api/pet').send({ name: 'Bobo', species: 'mochi', color: 7 }).expect(201);
    expect((await bob.get('/api/airport').expect(200)).body).toEqual([]);

    // Alice neglects Caillou until it leaves; Bob keeps Bobo fed.
    clock.advance(gameHours(rules, 24 * 6));
    await alice.get('/api/me').expect(200);

    const tickets: DepartureTicket[] = (await bob.get('/api/airport').expect(200)).body;
    expect(tickets).toHaveLength(1);
    expect(tickets[0]).toMatchObject({ name: 'Caillou', ownerName: 'Éléonore', mine: false });
    expect(tickets[0]).not.toHaveProperty('species');
    expect(tickets[0]).not.toHaveProperty('traits');
    expect(tickets[0]!.endedAt).toBeGreaterThan(tickets[0]!.bornAt);

    const own: DepartureTicket[] = (await alice.get('/api/airport').expect(200)).body;
    expect(own.map((t) => t.mine)).toEqual([true]);

    const search = async (q: string): Promise<string[]> =>
      ((await bob.get('/api/airport').query({ q }).expect(200)).body as DepartureTicket[]).map(
        (t) => t.name,
      );
    expect(await search('eleonore')).toEqual(['Caillou']);
    expect(await search('nobody')).toEqual([]);
  });
});
