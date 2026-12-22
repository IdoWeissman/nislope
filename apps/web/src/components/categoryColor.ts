import type { CategoryColor } from '../gql/graphql';

/** Whole class names, so Tailwind sees them. Tile = icon on its tint; bar = the colour alone. */
const COLORS: Record<CategoryColor, { tile: string; text: string; bar: string }> = {
  ORANGE: {
    tile: 'bg-cat-orange-tint text-cat-orange',
    text: 'text-cat-orange',
    bar: 'bg-cat-orange',
  },
  PINK: { tile: 'bg-cat-pink-tint text-cat-pink', text: 'text-cat-pink', bar: 'bg-cat-pink' },
  PLUM: { tile: 'bg-cat-plum-tint text-cat-plum', text: 'text-cat-plum', bar: 'bg-cat-plum' },
  INDIGO: {
    tile: 'bg-cat-indigo-tint text-cat-indigo',
    text: 'text-cat-indigo',
    bar: 'bg-cat-indigo',
  },
  CYAN: { tile: 'bg-cat-cyan-tint text-cat-cyan', text: 'text-cat-cyan', bar: 'bg-cat-cyan' },
  OLIVE: { tile: 'bg-cat-olive-tint text-cat-olive', text: 'text-cat-olive', bar: 'bg-cat-olive' },
  BROWN: { tile: 'bg-cat-brown-tint text-cat-brown', text: 'text-cat-brown', bar: 'bg-cat-brown' },
  SLATE: { tile: 'bg-cat-slate-tint text-cat-slate', text: 'text-cat-slate', bar: 'bg-cat-slate' },
};

export const categoryColor = (color: CategoryColor) => COLORS[color];
