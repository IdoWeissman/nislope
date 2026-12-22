import type { CategoryIcon } from '../gql/graphql';

/** A trip category's icon, or one nobody can pick: Other's and a recorded payment's. */
export type CategoryIconName = CategoryIcon | 'MORE' | 'PAYMENT';

/**
 * How each category icon is drawn: stroke paths on the 24px grid of components/Icons.tsx, kept as
 * data so the web and the phone app draw the same ones. The keys' order is the order of the icon
 * picker.
 */
export const CATEGORY_ICON_PATHS: Record<CategoryIconName, readonly string[]> = {
  FOOD: ['M7 3v18', 'M4 3v5a3 3 0 0 0 6 0V3', 'M17 21v-7', 'M17 14h-3V8c0-3 1.5-5 3-5z'],
  COFFEE: [
    'M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z',
    'M16 10h1.500a2.5 2.5 0 0 1 0 5H16',
    'M8 3v2M12 3v2',
  ],
  DRINKS: ['M5 4h14l-7 8z', 'M12 12v8', 'M8 20h8'],
  GROCERIES: ['M2 4h3l2.5 11h10L20 7H6', 'M9 20h.01M16 20h.01'],
  SHOPPING: ['M5 8h14l1 12H4z', 'M9 11V7a3 3 0 0 1 6 0v4'],
  GIFT: [
    'M4 12h16v8H4z',
    'M3 8h18v4H3z',
    'M12 8v12',
    'M12 8C9 8 7 7 7 5.5 7 3 11 3 12 8c1-5 5-5 5-2.500C17 7 15 8 12 8z',
  ],
  BED: ['M3 5v14', 'M3 16h18v3', 'M21 16v-3a3 3 0 0 0-3-3h-7v6', 'M7 12h.01'],
  CAR: ['M5 11l1.5-5h11L19 11', 'M3 11h18v6H3z', 'M6 17v2M18 17v2', 'M7 14h.01M17 14h.01'],
  BUS: [
    'M5 4h14a1 1 0 0 1 1 1v12H4V5a1 1 0 0 1 1-1z',
    'M4 11h16',
    'M12 4v7',
    'M7 17v3M17 17v3',
    'M7.5 14h.01M16.5 14h.01',
  ],
  TRAIN: [
    'M7 3h10a2 2 0 0 1 2 2v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2z',
    'M5 10h14',
    'M9 13.500h.01M15 13.500h.01',
    'M8 17l-2 4M16 17l2 4',
  ],
  PLANE: [
    'M12 2c1.2 0 2 1.5 2 3.500V9l7 4.500v2L14 13v5l2.5 2v1.500L12 20l-4.5 1.500V20L10 18v-5l-7 2.500v-2L10 9V5.500C10 3.5 10.8 2 12 2z',
  ],
  BOAT: ['M3 15h18l-3 5H6z', 'M12 15V3', 'M12 4l6 8h-6'],
  FUEL: [
    'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16',
    'M2 21h14',
    'M4 10h10',
    'M14 13h2a2 2 0 0 1 2 2v2a1.5 1.5 0 0 0 3 0V9l-3-3',
  ],
  TICKET: ['M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z', 'M14 7v2M14 11v2M14 15v2'],
  MUSEUM: ['M3 9l9-5 9 5z', 'M6 12v5M10 12v5M14 12v5M18 12v5', 'M3 20h18'],
  MUSIC: [
    'M9 18V5l11-2v13',
    'M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    'M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  ],
  CAMERA: ['M3 8h4l2-3h6l2 3h4v11H3z', 'M15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z'],
  BEACH: ['M3 12a9 9 0 0 1 18 0z', 'M12 12v7a2 2 0 0 0 4 0', 'M12 3V2'],
  MOUNTAIN: ['M2 20l7-13 4.5 8 2.5-4 6 9z', 'M7 11l2 1.5 2-1.5'],
  HEALTH: ['M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'],
  LAUNDRY: ['M5 3h14v18H5z', 'M16 13.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0z', 'M8 6.5h.01M11 6.5h.01'],
  PHONE: ['M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z', 'M11 18h2'],
  TAG: ['M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z', 'M7.5 7.500h.01'],
  PAYMENT: [
    'M2 6h20v12H2z',
    'M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    'M5.5 12h.01M18.5 12h.01',
  ],
  MORE: ['M5 12h.01M12 12h.01M19 12h.01'],
};
