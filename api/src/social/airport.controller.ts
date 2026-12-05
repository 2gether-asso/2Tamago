import { Controller, Get, Query } from '@nestjs/common';
import { CurrentSession, type Session } from '../auth/session.js';
import { AirportService } from './airport.service.js';

@Controller('airport')
export class AirportController {
  constructor(private readonly airport: AirportService) {}

  @Get()
  tickets(@CurrentSession() session: Session, @Query('q') query?: string) {
    return this.airport.tickets(session.playerId, typeof query === 'string' ? query : '');
  }
}
