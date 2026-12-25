import { Module } from '@nestjs/common';
import { PotController } from './pot.controller.js';
import { PotService } from './pot.service.js';

@Module({
  controllers: [PotController],
  providers: [PotService],
  exports: [PotService],
})
export class PotModule {}
