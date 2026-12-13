import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { MeResponse, PlayerProfile, VisitResponse } from '@2tamago/core/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { AppConfig } from '../src/config/app-config.js';
import { setupApp } from '../src/setup-app.js';

type Agent = ReturnType<typeof request.agent>;

describe('Hidden metrics of a companion (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AppConfig)
      .useValue(
        new AppConfig({
          DATABASE_URL: 'memory://',
          AUTH_DEV_LOGIN: 'true',
          ADMIN_DISCORD_IDS: 'dev:root',
        }),
      )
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

  it('shows them to the owner and to admins, and blanks them for other members', async () => {
    const alice = await signIn('Alice');
    const bob = await signIn('Bob');
    const root = await signIn('Root');
    await alice.post('/api/pet').send({ name: 'Pompon', species: 'mochi', color: 42 }).expect(201);
    const { player, pet }: MeResponse = (await alice.get('/api/me').expect(200)).body;
    expect(pet!.state.stats.energy).toBeGreaterThan(0);
    const visit = async (agent: Agent): Promise<VisitResponse> =>
      (await agent.get(`/api/village/${pet!.id}`).expect(200)).body;
    const profile = async (agent: Agent): Promise<PlayerProfile> =>
      (await agent.get(`/api/players/${player.id}`).expect(200)).body;

    for (const seen of [(await visit(alice)).pet, (await visit(root)).pet]) {
      expect(seen.state.stats.energy).toBe(pet!.state.stats.energy);
      expect(seen.state.bond).toBe(pet!.state.bond);
    }
    expect((await profile(root)).pet!.state.bond).toBe(pet!.state.bond);

    for (const seen of [(await visit(bob)).pet, (await profile(bob)).pet!]) {
      expect(seen.state.bond).toBe(0);
      expect(seen.state.stats).toMatchObject({ energy: 0, hygiene: 0, discipline: 0 });
      // What is shown to everyone stays.
      expect(seen.state.stats.happiness).toBe(pet!.state.stats.happiness);
      expect(seen.state.name).toBe('Pompon');
      expect(seen.mood).toBeDefined();
    }
  });
});
