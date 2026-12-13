import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { simulate } from '@2tamago/core';
import { eq } from 'drizzle-orm';
import { Clock } from '../common/clock.js';
import type { Database } from '../database/database.js';
import { pets } from '../database/schema.js';
import { GameRulesService } from '../game/game-rules.service.js';
import { PetsService } from './pets.service.js';

/** How often the living pets are looked at for a departure. */
export const SWEEP_INTERVAL_MS = 60_000;

/**
 * A pet that nobody opens would only leave (and be announced) on its owner's next visit, if ever.
 * This looks at the living pets and saves the ones that left in the meantime, through
 * `PetsService.sync`, so the departure is recorded and announced when it happens.
 */
@Injectable()
export class DepartureSweeper implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DepartureSweeper.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly petsService: PetsService,
    private readonly gameRules: GameRulesService,
    private readonly clock: Clock,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.sweep(), SWEEP_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** One pass. Public for tests; never throws. Returns how many pets were saved as gone. */
  async sweep(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let left = 0;
    try {
      const now = this.clock.now();
      const rules = this.gameRules.current;
      const rows = await this.db
        .select({ id: pets.id, state: pets.state })
        .from(pets)
        .where(eq(pets.status, 'alive'));
      for (const { id, state } of rows) {
        try {
          const { events } = simulate(state, now, rules);
          if (!events.some((event) => event.type === 'departed')) continue;
          await this.petsService.sync(eq(pets.id, id));
          left++;
        } catch (error) {
          this.logger.warn(`Departure sweep for a pet failed: ${(error as Error).message}`);
        }
      }
    } catch (error) {
      this.logger.warn(`Departure sweep failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
    return left;
  }
}
