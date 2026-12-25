import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createPet, gameHours, withRules } from '@2tamago/core';
import type { MeResponse, PushPayload } from '@2tamago/core/contracts';
import { getDrizzleToken } from '@nestjs/drizzle';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { Clock } from '../src/common/clock.js';
import { AppConfig } from '../src/config/app-config.js';
import type { Database } from '../src/database/database.js';
import { pets, walks } from '../src/database/schema.js';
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
    await place(alice.id, 1, 'Affamé', 10);
    await place(alice.id, 2, 'Repu');
    const notifier = app.get(PushNotifier);
    for (let check = 0; check < 3; check++) await notifier.check();
    const hungry = () => sender.sent.filter((message) => message.kind === 'hungry');
    expect(hungry().map((message) => message.petName)).toEqual(['Affamé']);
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
