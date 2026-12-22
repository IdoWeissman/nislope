import { categoryLook, type CategoryLook, type TripCategory } from '../lib/categories';
import { CATEGORY_ICON_PATHS, type CategoryIconName } from '../lib/categoryIcons';
import { categoryColor } from './categoryColor';

/** A category's icon alone, in the text colour around it. Decorative: its name is always beside it. */
export function CategoryIcon({
  icon,
  size = 18,
  className,
}: {
  icon: CategoryIconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      // three dots are nothing but their stroke
      strokeWidth={icon === 'MORE' ? 3 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {CATEGORY_ICON_PATHS[icon].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const TILE_SIZES = { sm: ['size-6', 14], md: ['size-9', 18], lg: ['size-11', 22] } as const;

/** The icon on its colour's tint (rules §2 · 05 · Categories). `sm` 24px, `md` 36px, `lg` 44px. */
export function CategoryTile({
  look,
  size = 'md',
}: {
  look: Omit<CategoryLook, 'icon'> & { icon: CategoryIconName };
  size?: keyof typeof TILE_SIZES;
}) {
  const [box, icon] = TILE_SIZES[size];
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-control ${box} ${categoryColor(look.color).tile}`}
    >
      <CategoryIcon icon={look.icon} size={icon} />
    </span>
  );
}

/** An expense's tile in the lists; a recorded payment wears a banknote instead of a category. */
export function ExpenseTile({
  expense,
  categories,
}: {
  expense: { category: string; isSettlement: boolean };
  categories: readonly TripCategory[];
}) {
  return (
    <CategoryTile
      look={
        expense.isSettlement
          ? { icon: 'PAYMENT', color: 'SLATE' }
          : categoryLook(expense.category, categories)
      }
    />
  );
}
