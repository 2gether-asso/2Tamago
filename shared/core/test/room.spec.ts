import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  EMPTY_ROOM,
  isForSale,
  isUnique,
  ITEMS,
  roomProblem,
  tradeProblem,
  visibleRoom,
  type DecorId,
  type Room,
} from '../src/index.js';
import { rulesOverridesBody } from '../src/contracts/index.js';

const all = () => true;
const rules = { maxRoomProps: 3 };
const room = (patch: Partial<Room>): Room => ({ ...EMPTY_ROOM, ...patch });

describe('room', () => {
  it('accepts an empty room and a furnished one', () => {
    expect(roomProblem(EMPTY_ROOM, () => false, rules)).toBeNull();
    expect(
      roomProblem(
        room({ wall: 'wall_stars', floor: 'floor_wood', props: ['plant', 'lamp', 'cushion'] }),
        all,
        rules,
      ),
    ).toBeNull();
  });

  it('refuses what is not decoration, or in the wrong place', () => {
    expect(roomProblem(room({ props: ['cookie' as DecorId] }), all, rules)).toBe('unknown_item');
    expect(roomProblem(room({ wall: 'nothing' as DecorId }), all, rules)).toBe('unknown_item');
    expect(roomProblem(room({ wall: 'floor_wood' }), all, rules)).toBe('wrong_slot');
    expect(roomProblem(room({ floor: 'plant' }), all, rules)).toBe('wrong_slot');
    expect(roomProblem(room({ props: ['wall_sea'] }), all, rules)).toBe('wrong_slot');
  });

  it('limits the props, with no duplicate', () => {
    const four: DecorId[] = ['plant', 'lamp', 'cushion', 'fishbowl'];
    expect(roomProblem(room({ props: four }), all, rules)).toBe('too_many_props');
    expect(roomProblem(room({ props: four }), all, { maxRoomProps: 4 })).toBeNull();
    expect(roomProblem(room({ props: ['plant', 'plant'] }), all, rules)).toBe('duplicate');
  });

  it('allows more than three props by default, and the limit is an admin rule', () => {
    expect(DEFAULT_RULES.maxRoomProps).toBeGreaterThan(3);
    const four: DecorId[] = ['plant', 'lamp', 'cushion', 'fishbowl'];
    expect(roomProblem(room({ props: four }), all, DEFAULT_RULES)).toBeNull();
    expect(rulesOverridesBody.safeParse({ maxRoomProps: 8 }).success).toBe(true);
    expect(rulesOverridesBody.safeParse({ maxRoomProps: -1 }).success).toBe(false);
  });

  it('sells the newer decoration, each in the slot it fits', () => {
    const slots = {
      wall_sunset: 'wall',
      wall_candy: 'wall',
      floor_grass: 'floor',
      floor_checker: 'floor',
      bookshelf: 'prop',
      teddy: 'prop',
      globe: 'prop',
    } as const;
    for (const [id, slot] of Object.entries(slots)) {
      expect(isForSale(id), id).toBe(true);
      expect(isUnique(id), id).toBe(true);
      const item = ITEMS[id as keyof typeof slots];
      expect('slot' in item && item.slot, id).toBe(slot);
    }
    expect(
      roomProblem(room({ wall: 'wall_candy', floor: 'floor_grass', props: ['globe'] }), all, rules),
    ).toBeNull();
  });

  it('only holds what the player owns', () => {
    const owns = (id: DecorId) => id === 'plant';
    expect(roomProblem(room({ props: ['plant'] }), owns, rules)).toBeNull();
    expect(roomProblem(room({ props: ['plant', 'lamp'] }), owns, rules)).toBe('not_owned');
    expect(roomProblem(room({ wall: 'wall_sea' }), owns, rules)).toBe('not_owned');
  });

  it('shows only what is still valid and owned', () => {
    const stored = {
      wall: 'wall_sea',
      floor: 'plant', // wrong slot
      props: ['lamp', 'lamp', 'cookie', 'plant', 'fishbowl', 'cushion'],
    } as unknown as Room;
    const owns = (id: DecorId) => id !== 'plant';
    expect(visibleRoom(stored, owns, rules)).toEqual({
      wall: 'wall_sea',
      floor: null,
      props: ['lamp', 'fishbowl', 'cushion'],
    });
    expect(visibleRoom(null, all, rules)).toEqual(EMPTY_ROOM);
    expect(visibleRoom({ props: 'oops' } as unknown as Room, all, rules)).toEqual(EMPTY_ROOM);
  });

  it('keeps decoration once, like accessories, and sells it', () => {
    expect(isUnique('plant')).toBe(true);
    expect(isUnique('ribbon')).toBe(true);
    expect(isUnique('cookie')).toBe(false);
    expect(tradeProblem({ plant: 2 }, {}, 0, 0)).toBe('bad_quantity');
    expect(tradeProblem({ plant: 1 }, {}, 0, 0)).toBeNull();
    for (const item of Object.values(ITEMS)) {
      if (item.kind === 'decor') expect(isForSale(item.id), item.id).toBe(true);
    }
  });
});
