import { useApolloClient, useMutation } from '@apollo/client/react';
import { useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { categoryColor } from '../../components/categoryColor';
import { CategoryIcon, CategoryTile } from '../../components/CategoryIcon';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Dialog } from '../../components/Dialog';
import { TextField } from '../../components/Fields';
import { PencilIcon, PlusIcon, TrashIcon } from '../../components/Icons';
import { useToast } from '../../components/Toast';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  categoryLook,
  MAX_CATEGORY_NAME,
  nextColor,
  USUAL_CATEGORIES,
  type TripCategory,
} from '../../lib/categories';
import { messageFromError } from '../../lib/errors';
import { categoryLabel } from '../../lib/expenseFilters';
import { useMessages } from '../../lib/language';
import {
  AddTripCategoryDocument,
  DeleteTripCategoryDocument,
  ExpensesDocument,
  UpdateTripCategoryDocument,
} from './queries';

/**
 * The lists, stats and pickers all show categories, so a change waits for them to catch up. On its
 * own, not as the mutation's `refetchQueries`: a failed refresh must not read as a failed save.
 */
function useRefresh() {
  const client = useApolloClient();
  return () => client.refetchQueries({ include: [ExpensesDocument] }).catch(() => undefined);
}

/**
 * §2 · 05 · Categories: the trip's own categories, which editors add, change and delete, and the
 * usual five every trip has. Adding and editing take the dialog's place, so there is one dialog.
 */
export function CategoriesDialog({
  tripId,
  categories,
  onClose,
}: {
  tripId: string;
  categories: readonly TripCategory[];
  onClose: () => void;
}) {
  const t = useMessages().categories;
  const toast = useToast();
  const [editing, setEditing] = useState<TripCategory | 'new' | null>(null);
  const [deleting, setDeleting] = useState<TripCategory | null>(null);
  const [remove, { loading: removing }] = useMutation(DeleteTripCategoryDocument);
  const refresh = useRefresh();

  if (editing) {
    const category = editing === 'new' ? null : editing;
    return (
      <CategoryDialog
        key={category?.id ?? 'new'}
        tripId={tripId}
        categories={categories}
        category={category}
        onClose={() => setEditing(null)}
        onSaved={(name) => {
          setEditing(null);
          toast(category ? t.updated : t.added(name));
        }}
      />
    );
  }

  return (
    <Dialog open onClose={onClose} title={t.title}>
      <div className="flex flex-col gap-5">
        <p className="text-sm text-ink-secondary">{t.intro}</p>
        <section aria-label={t.own} className="flex flex-col gap-2">
          <h3 className="text-sm font-bold">{t.own}</h3>
          {categories.length === 0 ? (
            <p className="rounded-card border border-dashed border-border-input p-4 text-sm text-ink-secondary">
              {t.none}
            </p>
          ) : (
            <ul className="flex flex-col">
              {categories.map((c) => (
                <li
                  key={c.id}
                  className="flex min-h-14 items-center gap-3 border-b border-surface-muted"
                >
                  <CategoryTile look={c} />
                  <span className="min-w-0 flex-1 text-sm font-semibold wrap-anywhere">
                    {c.name}
                  </span>
                  <span className="-me-2 flex">
                    <button
                      type="button"
                      aria-label={t.edit(c.name)}
                      onClick={() => setEditing(c)}
                      className="flex size-11 items-center justify-center rounded-control text-ink-muted hover:bg-surface-muted hover:text-ink"
                    >
                      <PencilIcon size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label={t.delete(c.name)}
                      onClick={() => setDeleting(c)}
                      className="flex size-11 items-center justify-center rounded-control text-ink-muted hover:bg-surface-muted hover:text-negative-ink"
                    >
                      <TrashIcon size={16} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Button className="mt-1 self-start" onClick={() => setEditing('new')}>
            <PlusIcon />
            {t.add}
          </Button>
        </section>
        <section aria-label={t.usual} className="flex flex-col gap-3">
          <h3 className="text-sm font-bold">{t.usual}</h3>
          <ul className="flex flex-wrap gap-x-5 gap-y-3">
            {USUAL_CATEGORIES.map((c) => (
              <li key={c} className="flex items-center gap-2 text-sm">
                <CategoryTile look={categoryLook(c, [])} size="sm" />
                {categoryLabel(c)}
              </li>
            ))}
          </ul>
        </section>
      </div>
      {deleting && (
        <ConfirmDialog
          title={t.deleteTitle}
          body={t.deleteBody(deleting.name)}
          confirmLabel={t.deleteConfirm}
          busy={removing}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            try {
              await remove({ variables: { id: deleting.id } });
              await refresh();
              setDeleting(null);
              toast(t.deleted(deleting.name));
            } catch (err) {
              toast(messageFromError(err), 'error');
            }
          }}
        />
      )}
    </Dialog>
  );
}

/** New category and Edit category: a name, a colour and an icon, with the tile they make. */
export function CategoryDialog({
  tripId,
  categories,
  category = null,
  onClose,
  onSaved,
}: {
  tripId: string;
  categories: readonly TripCategory[];
  /** The one being edited; none makes a new one. */
  category?: TripCategory | null;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const all = useMessages();
  const t = all.categories;
  const [name, setName] = useState(category?.name ?? '');
  const [icon, setIcon] = useState(category?.icon ?? 'TAG');
  const [color, setColor] = useState(category?.color ?? nextColor(categories));
  const [add, addState] = useMutation(AddTripCategoryDocument);
  const [update, updateState] = useMutation(UpdateTripCategoryDocument);
  const refresh = useRefresh();
  const [refreshing, setRefreshing] = useState(false);
  const { loading: saving, error } = category ? updateState : addState;
  const loading = saving || refreshing;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const fields = { name, icon, color };
    try {
      const saved = category
        ? (await update({ variables: { input: { id: category.id, ...fields } } })).data
            ?.updateTripCategory
        : (await add({ variables: { input: { tripId, ...fields } } })).data?.addTripCategory;
      if (!saved) return;
      setRefreshing(true);
      await refresh();
      onSaved(saved.name);
    } catch {
      /* rendered below */
    }
  };

  return (
    <Dialog open onClose={onClose} title={category ? t.editTitle : t.add}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <div className="flex items-start gap-3">
          {/* level with the field, under its label */}
          <span className="pt-[26px]">
            <CategoryTile look={{ icon, color }} size="lg" />
          </span>
          <div className="min-w-0 flex-1">
            <TextField
              label={t.name}
              required
              autoFocus={!category}
              maxLength={MAX_CATEGORY_NAME}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.namePlaceholder}
              hint={category ? t.renames : t.everyoneSees}
            />
          </div>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">{t.color}</legend>
          <div className="-mx-1.5 grid max-w-96 grid-cols-8">
            {CATEGORY_COLORS.map((c) => (
              <label
                key={c}
                title={t.colors[c]}
                className="relative flex h-11 cursor-pointer items-center justify-center"
              >
                <input
                  type="radio"
                  name="category-color"
                  aria-label={t.colors[c]}
                  checked={c === color}
                  onChange={() => setColor(c)}
                  className="peer absolute inset-0 cursor-pointer appearance-none rounded-control"
                />
                <span
                  className={`pointer-events-none size-7 rounded-full ring-offset-2 ring-offset-surface peer-checked:ring-2 peer-checked:ring-ink ${categoryColor(c).bar}`}
                />
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">{t.icon}</legend>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1">
            {CATEGORY_ICONS.map((i) => (
              <label
                key={i}
                title={t.icons[i]}
                className={`relative flex h-11 cursor-pointer items-center justify-center rounded-control ${
                  i === icon
                    ? `ring-2 ring-ink ring-inset ${categoryColor(color).tile}`
                    : 'text-ink-secondary hover:bg-surface-muted'
                }`}
              >
                <input
                  type="radio"
                  name="category-icon"
                  aria-label={t.icons[i]}
                  checked={i === icon}
                  onChange={() => setIcon(i)}
                  className="absolute inset-0 cursor-pointer appearance-none rounded-control"
                />
                <CategoryIcon icon={i} size={20} className="pointer-events-none" />
              </label>
            ))}
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-negative-ink">
            {messageFromError(error)}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
          <Button variant="secondary" onClick={onClose}>
            {all.common.cancel}
          </Button>
          <Button type="submit" disabled={loading || !name.trim()}>
            {loading ? all.common.saving : category ? all.common.save : t.saveNew}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
