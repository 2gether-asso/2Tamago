import { Controller, Get } from '@nestjs/common';
import type { CommonPotDto } from '@2tamago/core/contracts';
import { PotService } from './pot.service.js';

@Controller('pot')
export class PotController {
  constructor(private readonly pot: PotService) {}

  @Get()
  async get(): Promise<CommonPotDto> {
    return { balance: await this.pot.balance() };
  }
}
