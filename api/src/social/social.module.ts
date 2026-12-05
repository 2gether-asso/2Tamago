import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module.js';
import { PetsModule } from '../pets/pets.module.js';
import { EventsModule } from '../events/events.module.js';
import { MissionsModule } from '../missions/missions.module.js';
import { PlayersModule } from '../players/players.module.js';
import { PushModule } from '../push/push.module.js';
import { AirportController } from './airport.controller.js';
import { AirportService } from './airport.service.js';
import { CommunityController } from './community.controller.js';
import { CommunityService } from './community.service.js';
import { DaycareController } from './daycare.controller.js';
import { DaycareService } from './daycare.service.js';
import { FavoritesService } from './favorites.service.js';
import { SocialController } from './social.controller.js';
import { TradesController } from './trades.controller.js';
import { TradesService } from './trades.service.js';
import { VillageService } from './village.service.js';
import { WishlistController } from './wishlist.controller.js';
import { WishlistService } from './wishlist.service.js';
import { WalksService } from './walks.service.js';

@Module({
  imports: [MissionsModule, PetsModule, PlayersModule, ActivityModule, PushModule, EventsModule],
  controllers: [
    SocialController,
    AirportController,
    CommunityController,
    DaycareController,
    TradesController,
    WishlistController,
  ],
  providers: [
    VillageService,
    AirportService,
    WalksService,
    FavoritesService,
    CommunityService,
    DaycareService,
    TradesService,
    WishlistService,
  ],
  exports: [TradesService],
})
export class SocialModule {}
