import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module.js';
import { PetsModule } from '../pets/pets.module.js';
import { PlayersModule } from '../players/players.module.js';
import { ShopController } from './shop.controller.js';

@Module({
  imports: [PlayersModule, EventsModule, PetsModule],
  controllers: [ShopController],
})
export class ShopModule {}
