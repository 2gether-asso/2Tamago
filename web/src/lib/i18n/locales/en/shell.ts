import type { shell as fr } from '../fr/shell.ts';

/** The app chrome: navigation bar, header and theme switcher. */
export const shell: Record<keyof typeof fr, string> = {
  'nav.home': 'Home',
  'nav.contests': 'Contests',
  'nav.work': 'Work',
  'nav.village': 'Village',
  'nav.shop': 'Shop',
  'nav.journal': 'Journal',
  'nav.walks': 'Walks',
  'nav.sheet': 'Sheet',
  'nav.album': 'Album',
  'nav.admin': 'Admin',
  'nav.places': 'Village places',
  'nav.residence': 'Senior Residence',
  'nav.airport': 'Airport',

  'theme.system': 'Automatic theme',
  'theme.light': 'Day theme',
  'theme.dark': 'Night theme',
  'theme.cycle': '{label} (click to change)',

  'search.open': 'Search (Ctrl+K)',
  'search.title': 'Search',
  'search.placeholder': 'A player or a companion…',
  'search.hint': 'Type at least {min} letters.',
  'search.none': 'No result.',
  'search.failed': 'The search failed, try again.',
  'search.pets': 'Companions',
  'search.players': 'Players',
  'search.retired': 'retired',
  'search.close': 'Close',

  'header.guide': 'Game guide',
  'header.coins': 'Coins',
  'header.logout': 'Log out',
};
