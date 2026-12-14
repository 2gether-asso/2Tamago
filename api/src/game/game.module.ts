import { Global, Module } from '@nestjs/common';
import { ContestsModule } from '../contests/contests.module.js';
import { AdminController } from './admin.controller.js';
import { GameController } from './game.controller.js';
import { AdminStatsService } from './admin-stats.service.js';
import { GameRulesService } from './game-rules.service.js';

@Global()
@Module({
  imports: [ContestsModule],
  controllers: [GameController, AdminController],
  providers: [GameRulesService, AdminStatsService],
  exports: [GameRulesService],
})
export class GameModule {}
