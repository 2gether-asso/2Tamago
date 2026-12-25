import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  adoptBody,
  ownerActionBody,
  petQuery,
  type AdoptBody,
  type OwnerActionBody,
} from '@2tamago/core/contracts';
import { CurrentSession, type Session } from '../auth/session.js';
import { PetsService } from './pets.service.js';

@Controller()
export class PetsController {
  constructor(private readonly pets: PetsService) {}

  /** Everything the home screen needs, in one call. */
  @Get('me')
  me(@CurrentSession() session: Session) {
    return this.pets.me(session.playerId, session.isAdmin);
  }

  @Post('pet')
  adopt(@CurrentSession() session: Session, @Body({ schema: adoptBody }) body: AdoptBody) {
    return this.pets.adopt(session.playerId, body);
  }

  @Post('pet/actions')
  act(
    @CurrentSession() session: Session,
    @Body({ schema: ownerActionBody }) body: OwnerActionBody,
    @Query('pet', { schema: petQuery }) petId?: string,
  ) {
    return this.pets.act(session.playerId, body, petId);
  }

  @Get('album')
  album(@CurrentSession() session: Session) {
    return this.pets.album(session.playerId);
  }

  @Post('album/:petId/flower')
  @HttpCode(204)
  async flower(
    @CurrentSession() session: Session,
    @Param('petId', ParseUUIDPipe) petId: string,
  ): Promise<void> {
    await this.pets.layFlower(session.playerId, petId);
  }

  @Post('album/:petId/cuddle')
  @HttpCode(204)
  async cuddle(
    @CurrentSession() session: Session,
    @Param('petId', ParseUUIDPipe) petId: string,
  ): Promise<void> {
    await this.pets.cuddle(session.playerId, petId);
  }
}
