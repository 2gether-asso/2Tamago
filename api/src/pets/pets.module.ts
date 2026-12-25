import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module.js';
import { NamesModule } from '../moderation/names.module.js';
import { MissionsModule } from '../missions/missions.module.js';
import { PlayersModule } from '../players/players.module.js';
import { PotModule } from '../pot/pot.module.js';
import { PetsController } from './pets.controller.js';
import { PetSweeper } from './pet-sweeper.service.js';
import { PetsService } from './pets.service.js';

@Module({
  imports: [MissionsModule, PlayersModule, ActivityModule, NamesModule, PotModule],
  controllers: [PetsController],
  providers: [PetsService, PetSweeper],
  exports: [PetsService],
})
export class PetsModule {}
