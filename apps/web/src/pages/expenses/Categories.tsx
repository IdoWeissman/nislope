import { useApolloClient, useMutation } from '@apollo/client/react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { categoryColor } from '../../components/categoryColor';
import { CategoryIcon, CategoryTile } from '../../components/CategoryIcon';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Dialog } from '../../components/Dialog';
import { SelectField, TextField } from '../../components/Fields';
import { PencilIcon, PlusIcon, TrashIcon } from '../../components/Icons';
import { useToast } from '../../components/Toast';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  categoryChoices,
  categoryLook,
  followCategory,
  MAX_CATEGORY_NAME,
  nextColor,
  sameLook,
  suggestIcon,
  takenName,
  USUAL_CATEGORIES,
  type TripCategory,
} from '../../lib/categories';
import { messageFromError } from '../../lib/errors';
import { categoryLabel } from '../../lib/expenseFilters';
import { useMessages } from '../../lib/language';
import { useLayer } from '../../lib/layer';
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
 * usual five every trip has. Adding, editing and deleting open over it (`&category=new`, `=<id>`,
 * `&delete=<id>`) and come back to it.
 */
export function CategoriesDialog({
  tripId,
  categories,
  onShow,
  onClose,
}: {
  tripId: string;
  categories: readonly TripCategory[];
  /** Its expense count was pressed: show those expenses. */
  onShow: (category: TripCategory) => void;
  onClose: () => void;
}) {
  const all = useMessages();
  const t = all.categories;
  const toast = useToast();
  const form = useLayer('category');
  const confirm = useLayer('delete');
  // As it was when it opened: someone else may delete it while its form is up.
  const [opened, setOpened] = useState<TripCategory | null>(null);
  const named = (id: string | null) =>
    id === null ? null : opened?.id === id ? opened : (categories.find((c) => c.id === id) ?? null);
  const adding = form.value === 'new';
  const editing = named(form.value);
  const deleting = named(confirm.value);
  const addButton = useRef<HTMLButtonElement>(null);

  return (
    <Dialog open onClose={onClose} title={t.title}>
      <div className="flex flex-col gap-5">
        <p className="text-sm text-pretty text-ink-secondary">{t.intro}</p>
        <section aria-label={t.own} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">{t.own}</h3>
            <Button
              ref={addButton}
              variant={categories.length > 0 ? 'secondary' : 'primary'}
              onClick={() => form.open('new')}
            >
              <PlusIcon />
              {t.add}
            </Button>
          </div>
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
                  {c.expenseCount ? (
                    <button
                      type="button"
                      onClick={() => onShow(c)}
                      className="group relative flex min-h-11 min-w-0 flex-1 flex-col items-start rounded-control py-2 text-start"
                    >
                      <span className="text-sm font-semibold wrap-anywhere">{c.name}</span>{' '}
                      <span className="text-meta font-semibold text-accent-strong underline-offset-2 group-hover:underline">
                        {t.used(c.expenseCount, c.personalCount ?? 0)}
                      </span>{' '}
                      <span className="sr-only">{t.showUsed}</span>
                    </button>
                  ) : (
                    <span className="flex min-w-0 flex-1 flex-col py-2">
                      <span className="text-sm font-semibold wrap-anywhere">{c.name}</span>
                      <span className="text-meta text-ink-muted">{t.unused}</span>
                    </span>
                  )}
                  <span className="-me-2 flex">
                    <button
                      type="button"
                      aria-label={t.edit(c.name)}
                      onClick={() => {
                        setOpened(c);
                        form.open(c.id);
                      }}
                      className="flex size-11 items-center justify-center rounded-control text-ink-muted hover:bg-surface-muted hover:text-ink"
                    >
                      <PencilIcon size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label={t.delete(c.name)}
                      onClick={() => {
                        setOpened(c);
                        confirm.open(c.id);
                      }}
                      className="flex size-11 items-center justify-center rounded-control text-ink-muted hover:bg-surface-muted hover:text-negative-ink"
                    >
                      <TrashIcon size={16} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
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
      {(adding || editing) && (
        <CategoryDialog
          tripId={tripId}
          categories={categories}
          category={editing}
          onClose={form.close}
          onSaved={(name) => {
            form.close();
            toast(editing ? t.updated : t.added(name));
          }}
        />
      )}
      {deleting && (
        <DeleteCategory
          category={deleting}
          categories={categories}
          returnFocus={() => addButton.current}
          onClose={confirm.close}
          onDeleted={() => setOpened(null)}
        />
      )}
    </Dialog>
  );
}

/** What deleting does, in numbers, and where the category's expenses go. */
function DeleteCategory({
  category: opened,
  categories,
  returnFocus,
  onClose,
  onDeleted,
}: {
  category: TripCategory;
  categories: readonly TripCategory[];
  returnFocus: () => HTMLElement | null | undefined;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const t = useMessages().categories;
  const toast = useToast();
  // As it is now: someone may use or rename it, or the one it moves to, while this is open.
  const category = categories.find((c) => c.id === opened.id) ?? opened;
  const [moveTo, setMoveTo] = useState('Other');
  const [known, setKnown] = useState(categories);
  if (categories !== known) {
    setKnown(categories);
    setMoveTo(followCategory(moveTo, known, categories, 'Other'));
  }
  const [remove, { loading, error }] = useMutation(DeleteTripCategoryDocument);
  const refresh = useRefresh();
  const [refreshing, setRefreshing] = useState(false);
  const count = category.expenseCount ?? 0;
  const others = categories.filter((c) => c.id !== category.id);
  const to = categoryLabel(moveTo);

  return (
    <ConfirmDialog
      title={t.deleteTitle(category.name)}
      body={
        <div className="flex flex-col gap-4">
          <p>{t.deleteBody(count, category.personalCount ?? 0, to)}</p>
          {count > 0 && (
            <SelectField
              label={t.moveTo}
              value={moveTo}
              onValueChange={setMoveTo}
              options={categoryChoices(others, 'Other').map((c) => ({
                value: c,
                label: categoryLabel(c),
                icon: <CategoryTile look={categoryLook(c, others)} size="sm" />,
              }))}
            />
          )}
          <p>{t.deletePersonal(to)}</p>
        </div>
      }
      error={error && messageFromError(error)}
      confirmLabel={t.deleteConfirm}
      busy={loading || refreshing}
      returnFocus={returnFocus}
      onClose={onClose}
      onConfirm={async () => {
        try {
          await remove({ variables: { id: category.id, moveTo } });
        } catch {
          return; // shown in the dialog
        }
        setRefreshing(true);
        await refresh();
        onClose();
        onDeleted();
        toast(t.deleted(category.name, count, to));
      }}
    />
  );
}

/** New category and Edit category: a name, a colour and an icon, with the tile they make. */
export function CategoryDialog({
  tripId,
  categories,
  category = null,
  returnFocus,
  onClose,
  onSaved,
}: {
  tripId: string;
  categories: readonly TripCategory[];
  /** The one being edited; none makes a new one. */
  category?: TripCategory | null;
  returnFocus?: () => HTMLElement | null | undefined;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const all = useMessages();
  const t = all.categories;
  const [name, setName] = useState(category?.name ?? '');
  // A new one takes the icon its name suggests until someone picks one.
  const [picked, setPicked] = useState(category?.icon ?? null);
  const icon = picked ?? suggestIcon(name) ?? 'TAG';
  const [dirty, setDirty] = useState(false);
  const [color, setColor] = useState(category?.color ?? nextColor(categories));
  const [add, addState] = useMutation(AddTripCategoryDocument);
  const [update, updateState] = useMutation(UpdateTripCategoryDocument);
  const refresh = useRefresh();
  const [refreshing, setRefreshing] = useState(false);
  const { loading: saving, error } = category ? updateState : addState;
  const loading = saving || refreshing;
  // Not while saving: the new one is in the trip's list before this closes, and isn't its own clash.
  const taken = loading ? null : takenName(name, categories, category?.id);
  const alike = loading ? null : sameLook({ icon, color }, categories, category?.id);
  const formId = useId();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading || taken || !name.trim()) return;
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
    <Dialog
      open
      onClose={onClose}
      title={category ? t.editTitle : t.add}
      dirty={dirty}
      returnFocus={returnFocus}
      footer={
        <>
          {error && (
            <p role="alert" className="w-full text-sm text-negative-ink">
              {messageFromError(error)}
            </p>
          )}
          <Button variant="secondary" onClick={onClose}>
            {all.common.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={loading || !name.trim() || !!taken}>
            {loading ? all.common.saving : category ? all.common.save : t.saveNew}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={submit}
        onChange={() => setDirty(true)}
        className="flex flex-col gap-5"
      >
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
              error={taken && (taken.usual ? t.takenUsual(taken.name) : t.takenOwn(taken.name))}
              hint={category ? t.renames : t.everyoneSees}
            />
          </div>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">{t.color}</legend>
          <div className="-mx-1.5 grid max-w-96 grid-cols-4 min-[380px]:grid-cols-8">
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
                  onChange={() => setPicked(i)}
                  className="absolute inset-0 cursor-pointer appearance-none rounded-control"
                />
                <CategoryIcon icon={i} size={20} className="pointer-events-none" />
              </label>
            ))}
          </div>
          <p role="status" className="mt-1 text-meta wrap-anywhere text-ink-secondary">
            {alike && t.looksLike(categoryLabel(alike))}
          </p>
        </fieldset>
      </form>
    </Dialog>
  );
}
