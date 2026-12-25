import type { INestApplication } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { Test } from '@nestjs/testing';
import { wealthTax, withRules } from '@2tamago/core';
import type { CommonPotDto, MeResponse } from '@2tamago/core/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Clock } from '../src/common/clock.js';
import { AppConfig } from '../src/config/app-config.js';
import type { Database } from '../src/database/database.js';
import { players } from '../src/database/schema.js';
import { setupApp } from '../src/setup-app.js';

class FakeClock extends Clock {
  time = Date.UTC(2026, 10, 9, 9);
  override now() {
    return this.time;
  }
}
type Agent = ReturnType<typeof request.agent>;
const rules = withRules();
const DAY = 24 * 3_600_000;

describe('Common pot (e2e)', () => {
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
  const me = async (agent: Agent): Promise<MeResponse> =>
    (await agent.get('/api/me').expect(200)).body;
  const pot = async (agent: Agent): Promise<CommonPotDto> =>
    (await agent.get('/api/pot').expect(200)).body;

  it('receives the wealth tax, once a day', async () => {
    const alice = await signIn('Alice');
    expect(await pot(alice)).toEqual({ balance: 0 });
    await me(alice);
    await app.get<Database>(getDrizzleToken()).update(players).set({ coins: 1500 });
    clock.time += DAY;

    const after = await me(alice);
    const tax = wealthTax(after.player.coins + (await pot(alice)).balance, rules);
    expect(tax).toBeGreaterThan(0);
    expect(await pot(alice)).toEqual({ balance: tax });

    await me(alice);
    expect(await pot(alice)).toEqual({ balance: tax });
    // The next day adds to it.
    clock.time += DAY;
    await me(alice);
    expect((await pot(alice)).balance).toBeGreaterThan(tax);
  });
});
