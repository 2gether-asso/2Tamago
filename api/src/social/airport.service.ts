import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { DepartureTicket } from '@2tamago/core/contracts';
import { eq } from 'drizzle-orm';
import type { Database } from '../database/database.js';
import { pets, players } from '../database/schema.js';

/** Other members' tickets shown at the airport (the viewer's own are never cut). */
const TICKET_LIMIT = 200;

/**
 * The airport: a read-only history of the companions who left their owner. Only their
 * receipt is kept, so nobody can see or interact with them anymore.
 */
@Injectable()
export class AirportService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Every ticket, the latest departure first. `query` matches the companion or owner name. */
  async tickets(viewerId: string, query = ''): Promise<DepartureTicket[]> {
    const rows = await this.db
      .select({ pet: pets, ownerName: players.displayName })
      .from(pets)
      .innerJoin(players, eq(players.id, pets.ownerId))
      .where(eq(pets.status, 'gone'));
    const needle = normalizeSearch(query);
    const matching = rows
      .map(({ pet, ownerName }) => ({
        petId: pet.id,
        name: pet.state.name,
        stage: pet.state.stage,
        ownerId: pet.ownerId,
        ownerName,
        mine: pet.ownerId === viewerId,
        bornAt: pet.state.bornAt,
        endedAt: pet.state.endedAt ?? pet.state.simulatedAt,
        careMistakes: pet.state.careMistakes,
      }))
      .filter(
        (ticket) =>
          needle === '' ||
          normalizeSearch(ticket.name).includes(needle) ||
          normalizeSearch(ticket.ownerName).includes(needle),
      )
      .sort((a, b) => b.endedAt - a.endedAt);
    const others = matching.filter((ticket) => !ticket.mine).slice(0, TICKET_LIMIT);
    return [...matching.filter((ticket) => ticket.mine), ...others].sort(
      (a, b) => b.endedAt - a.endedAt,
    );
  }
}

/** Lower case without accents, to search "eleonore" for "Éléonore". */
function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}
