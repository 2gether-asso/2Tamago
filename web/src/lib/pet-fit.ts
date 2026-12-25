/**
 * Where hair, clothes and head accessories sit on each species, in the 200×200 frame of
 * `PetSprite.svelte`. The bodies differ in height and width, so nothing worn can use one fixed
 * place. Ages need no entry: they scale the whole body group, what it wears included.
 */
import type { Hair, Species } from '@2tamago/core';

/** The dome of the head: an ellipse centred on x = 100. */
export interface Head {
  cy: number;
  rx: number;
  ry: number;
}

export const HEADS: Record<Species, Head> = {
  mochi: { cy: 125, rx: 64, ry: 67 },
  pyon: { cy: 125, rx: 62, ry: 58 },
  kumo: { cy: 100, rx: 50, ry: 50 },
  koro: { cy: 125, rx: 60, ry: 56 },
  nyao: { cy: 128, rx: 64, ry: 54 },
  toge: { cy: 130, rx: 58, ry: 50 },
  kame: { cy: 132, rx: 52, ry: 46 },
};

export const headTop = (species: Species) => HEADS[species].cy - HEADS[species].ry;

/** Head accessories (hats, crowns…) are drawn for a head whose top is at this height. */
const ACCESSORY_TOP = 66;
export const headwearOffset = (species: Species) => headTop(species) - ACCESSORY_TOP;

/** The lowest the fringe may fall without covering the eyes of the youngest, biggest faces. */
export const FRINGE_MAX = 100;

export const fringeOf = (species: Species) => Math.min(headTop(species) + 28, FRINGE_MAX);

/** Half the width of the face the hair leaves clear: wide enough for the eyes at every age. */
export const faceHalfWidth = (species: Species) => Math.max(39, HEADS[species].rx - 16);

const round = (n: number) => Math.round(n * 10) / 10;

/** The hair over the head, down to `bottom` beside the face, with the face left open. */
function cap(species: Species, bottom: number): string {
  const { cy, rx, ry } = HEADS[species];
  const [ox, oy] = [rx + 4, ry + 4];
  // The sides follow the head down to the temples, then drop to their ends.
  const temple = Math.min(bottom, cy - 8);
  const x = ox * Math.sqrt(1 - ((temple - cy) / oy) ** 2);
  const inner = faceHalfWidth(species);
  const fringe = fringeOf(species);
  return [
    `M ${round(100 - x)} ${bottom}`,
    `L ${round(100 - x)} ${temple}`,
    `A ${ox} ${oy} 0 0 1 ${round(100 + x)} ${temple}`,
    `L ${round(100 + x)} ${bottom}`,
    `L ${100 + inner} ${bottom}`,
    `C ${100 + inner} ${fringe + 4} ${100 + inner / 2} ${fringe} 100 ${fringe}`,
    `C ${100 - inner / 2} ${fringe} ${100 - inner} ${fringe + 4} ${100 - inner} ${bottom} Z`,
  ].join(' ');
}

/** The mane of long hair, drawn behind the body so it frames it without covering the face. */
function mane(species: Species): string {
  const { cy, rx, ry } = HEADS[species];
  const [ox, oy] = [rx + 9, ry + 9];
  return [
    `M ${100 - ox - 5} 170`,
    `Q ${100 - ox} ${cy + 14} ${100 - ox} ${cy}`,
    `A ${ox} ${oy} 0 0 1 ${100 + ox} ${cy}`,
    `Q ${100 + ox} ${cy + 14} ${100 + ox + 5} 170`,
    `Q 100 184 ${100 - ox - 5} 170 Z`,
  ].join(' ');
}

/** A haircut: what goes behind the body, what goes over it (SVG path data). */
export function hairPaths(species: Species, hair: Hair): { back?: string; front?: string } {
  const top = headTop(species);
  const width = HEADS[species].rx / 62;
  switch (hair) {
    case 'none':
      return {};
    case 'tuft': {
      const y = (n: number) => top + n;
      return {
        front: `M 100 ${y(6)} C 86 ${y(-14)} 106 ${y(-22)} 112 ${y(-34)} C 118 ${y(-20)} 122 ${y(-10)} 100 ${y(6)} Z`,
      };
    }
    case 'spiky': {
      const x = (n: number) => round(100 + (n - 100) * width);
      const y = (n: number) => top + n;
      const points = [
        [72, -16],
        [84, 2],
        [92, -26],
        [102, 0],
        [114, -24],
        [120, 2],
        [132, -14],
        [136, 14],
      ];
      return {
        front: `M ${x(66)} ${y(14)} ${points.map(([px, py]) => `L ${x(px!)} ${y(py!)}`).join(' ')} Q 100 ${y(-4)} ${x(66)} ${y(14)} Z`,
      };
    }
    case 'bob':
      return { front: cap(species, 132) };
    case 'long':
      return { back: mane(species), front: cap(species, 156) };
  }
}

/** Where clothes start (below the mouth); they are then cut to the outline of the body. */
export const collarOf = (species: Species) => (species === 'mochi' ? 142 : 146);
