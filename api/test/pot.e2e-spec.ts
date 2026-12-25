import type { INestApplication } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { Test } from '@nestjs/testing';
import { gameHours, wealthTax, withRules } from '@2tamago/core';
import type { ActionResponse, CommonPotDto, MeResponse } from '@2tamago/core/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Clock } from '../src/common/clock.js';
import { AppConfig } from '../src/config/app-config.js';
import type { Database } from '../src/database/database.js';
import { commonPot, pets, players } from '../src/database/schema.js';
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

  describe('doctor', () => {
    /** A player with a sick companion, the purse and the pot as given. */
    async function sickPlayer(coins: number, balance: number): Promise<Agent> {
      const agent = await signIn('Alice');
      await agent.post('/api/pet').send({ name: 'Pompon', species: 'mochi', color: 4 }).expect(201);
      clock.time += gameHours(rules, 1.7);
      const { pet } = await me(agent);
      const db = app.get<Database>(getDrizzleToken());
      await db.update(pets).set({
        state: { ...pet!.state, asleep: false, sickSince: clock.time, illness: 'infection' },
      });
      await db.update(players).set({ coins });
      await db.insert(commonPot).values({ id: 1, balance });
      return agent;
    }
    const consult = (agent: Agent) => agent.post('/api/pet/actions').send({ type: 'consultation' });

    it.each([
      { balance: 100, refund: 30, paid: 0 },
      { balance: 10, refund: 10, paid: 20 },
      { balance: 0, refund: 0, paid: 30 },
    ])('refunds $refund coins from a pot of $balance', async ({ balance, refund, paid }) => {
      const alice = await sickPlayer(50, balance);
      const body: ActionResponse = (await consult(alice).expect(201)).body;
      expect(body.pet.state.sickSince).toBeNull();
      expect(body.coins).toBe(50 - paid);
      expect(body.notices).toEqual([{ code: 'consultation', petName: 'Pompon', refund, paid }]);
      expect(await pot(alice)).toEqual({ balance: balance - refund });
      // Cured: a second visit has nothing to do, and costs nothing.
      await consult(alice).expect(409, /not_sick/);
      expect(await pot(alice)).toEqual({ balance: balance - refund });
    });

    it('changes nothing for a player who cannot pay what is missing', async () => {
      const alice = await sickPlayer(5, 10);
      await consult(alice).expect(409, /not_enough_coins/);
      expect(await pot(alice)).toEqual({ balance: 10 });
      const after = await me(alice);
      expect(after.pet!.state.sickSince).not.toBeNull();
      expect(after.player.coins).toBe(5);
    });

    it('treats a player with no coins when the pot covers it all', async () => {
      const alice = await sickPlayer(0, 30);
      await consult(alice).expect(201);
      expect(await pot(alice)).toEqual({ balance: 0 });
    });
  });
});
