import type { room as fr } from '../fr/room.ts';

/** The room: its decoration and the page to arrange it. */
export const room: Record<keyof typeof fr, string> = {
  'room.title': 'Customise',
  'room.link': '🎨 Customise',
  'room.hint':
    'Decoration and accessories are bought in the shop. Decoration shows at home, to visitors and on your profile; the equipped accessory is worn right away.',
  'room.accessories': 'Accessories',
  'room.clothes': 'Clothes',
  'room.wall': 'Wall',
  'room.floor': 'Floor',
  'room.props': 'Objects ({count}/{max})',
  'room.none': 'None',
  'room.save': 'Save',
  'room.saved': 'Room saved.',
  'room.reset': 'Discard changes',
  'room.nothing_owned': 'You do not own any decoration or accessory yet.',
  'room.to_shop': 'Go to the shop',
} as const;
