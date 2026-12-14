import { Body, Controller, Get, HttpCode, Post, Put, UseGuards } from '@nestjs/common';
import {
  refreshTricksBody,
  rulesOverridesBody,
  type AdminBalance,
  type AdminRulesResponse,
  type AdminStats,
  type RefreshTricksBody,
  type RulesOverridesBody,
} from '@2tamago/core/contracts';
import { ContestsService } from '../contests/contests.service.js';
import { AdminGuard } from './admin.guard.js';
import { AdminStatsService } from './admin-stats.service.js';
import { GameRulesService } from './game-rules.service.js';

@UseGuards(AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly rules: GameRulesService,
    private readonly stats: AdminStatsService,
    private readonly contests: ContestsService,
  ) {}

  /** Figures about the whole game, to follow it and to balance it. */
  @Get('stats')
  getStats(): Promise<AdminStats> {
    return this.stats.get();
  }

  /** Verdicts on the balance of the game, and the figures behind them. */
  @Get('balance')
  getBalance(): Promise<AdminBalance> {
    return this.stats.balance();
  }

  @Get('rules')
  getRules(): AdminRulesResponse {
    return this.rules.state;
  }

  /** Replaces the overrides; `{}` goes back to the defaults. */
  @Put('rules')
  saveRules(
    @Body({ schema: rulesOverridesBody }) overrides: RulesOverridesBody,
  ): Promise<AdminRulesResponse> {
    return this.rules.save(overrides);
  }

  /** Brings a member's tricks contest score up to what their companion has learned. */
  @Post('contests/tricks/refresh')
  @HttpCode(204)
  async refreshTricks(@Body({ schema: refreshTricksBody }) body: RefreshTricksBody): Promise<void> {
    await this.contests.refreshTricks(body.playerId, body.week);
  }
}
