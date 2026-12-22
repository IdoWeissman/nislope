import { useApolloClient, useMutation } from '@apollo/client/react';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { graphql } from '../../gql';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  categoryLabel,
  MAX_CATEGORY_NAME,
  nextColor,
  sameLook,
  suggestIcon,
  takenName,
  type TripCategory,
} from '../../lib/shared';
import { colors, lineHeight, radius, space, TOUCH } from '../../theme/tokens';
import { Button } from '../Button';
import { CATEGORY_COLOR, CategoryIcon, CategoryTile } from '../CategoryIcon';
import { Sheet } from '../Sheet';
import { Text } from '../Text';
import { TextField } from '../TextField';

export const NewCategoryDocument = graphql(`
  mutation NewCategory($input: AddTripCategoryInput!) {
    addTripCategory(input: $input) {
      id
      name
      icon
      color
      expenseCount
      personalCount
    }
  }
`);

export const ChangeCategoryDocument = graphql(`
  mutation ChangeCategory($input: UpdateTripCategoryInput!) {
    updateTripCategory(input: $input) {
      id
      name
      icon
      color
      expenseCount
      personalCount
    }
  }
`);

/**
 * New category and Edit category on the phone (rules §2 · 05 · Categories): a name, a colour and
 * an icon, with the tile they make. Opened from the Categories screen and the expense form.
 */
export function CategorySheet({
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
  const client = useApolloClient();
  const [name, setName] = useState(category?.name ?? '');
  // A new one takes the icon its name suggests until someone picks one.
  const [picked, setPicked] = useState(category?.icon ?? null);
  const icon = picked ?? suggestIcon(name) ?? 'TAG';
  const [chosenColor, setColor] = useState(category?.color ?? null);
  // Not kept in state: a link can open this before the trip's categories have loaded.
  const color = chosenColor ?? nextColor(categories);
  const [unnamed, setUnnamed] = useState(false);
  // Said above the button: the name is not what went wrong.
  const [failed, setFailed] = useState<string | null>(null);
  const [add, addState] = useMutation(NewCategoryDocument);
  const [update, updateState] = useMutation(ChangeCategoryDocument);
  const [refreshing, setRefreshing] = useState(false);
  const dirty =
    name !== (category?.name ?? '') ||
    picked !== (category?.icon ?? null) ||
    chosenColor !== (category?.color ?? null);
  // The rows run a little past the sheet's padding, so eight 44px targets fit a 360px phone. On a
  // narrower one the colours make two rows of four.
  const { width, fontScale } = useWindowDimensions();
  const across = Math.min(8, Math.floor((width - 2 * space.m + 2 * GRID_OUTSET) / TOUCH));
  const iconCell = { width: `${100 / across}%` as const };
  const colorCell = { width: across === 8 ? ('12.5%' as const) : ('25%' as const) };
  const busy = addState.loading || updateState.loading || refreshing;
  // Not while saving: the new one is in the trip's list before this closes, and isn't its own clash.
  const taken = busy ? null : takenName(name, categories, category?.id);
  const alike = busy ? null : sameLook({ icon, color }, categories, category?.id);

  async function save() {
    if (!name.trim()) {
      setUnnamed(true);
      return;
    }
    if (taken) return;
    setFailed(null);
    setColor(color); // the default moves on once this one is in the list
    const fields = { name, icon, color };
    let saved: string | undefined;
    try {
      saved = category
        ? (await update({ variables: { input: { id: category.id, ...fields } } })).data
            ?.updateTripCategory.name
        : (await add({ variables: { input: { tripId, ...fields } } })).data?.addTripCategory.name;
    } catch (err) {
      setFailed(messageFromError(err));
      return;
    }
    // Every list, stat and picker shows categories, so they catch up before the sheet closes.
    setRefreshing(true);
    await client.refetchQueries({ include: 'active' }).catch(() => undefined);
    onSaved(saved ?? name.trim());
  }

  return (
    <Sheet
      title={category ? t.editTitle : t.add}
      onClose={onClose}
      dirty={dirty}
      footer={
        <View style={{ gap: space.s }}>
          {failed && (
            <Text accessibilityRole="alert" color={colors.negativeInk}>
              {failed}
            </Text>
          )}
          <Button
            testID="category-save"
            label={busy ? all.common.saving : category ? all.common.save : t.saveNew}
            busy={busy}
            disabled={!!taken}
            onPress={() => void save()}
          />
        </View>
      }
    >
      <View style={styles.nameRow}>
        {/* level with the field, under its label, also when an error shows below it */}
        <View style={{ paddingTop: lineHeight.body * fontScale + 6 }}>
          <CategoryTile look={{ icon, color }} size="lg" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <TextField
            testID="category-name"
            label={t.name}
            value={name}
            onChangeText={(v) => {
              setName(v);
              setUnnamed(false);
            }}
            maxLength={MAX_CATEGORY_NAME}
            placeholder={t.namePlaceholder}
            error={
              taken
                ? taken.usual
                  ? t.takenUsual(taken.name)
                  : t.takenOwn(taken.name)
                : unnamed
                  ? t.nameEmpty
                  : null
            }
            hint={category ? t.renames : t.everyoneSees}
          />
        </View>
      </View>
      <View style={{ gap: space.xs }}>
        <Text variant="strong">{t.color}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t.color} style={styles.grid}>
          {CATEGORY_COLORS.map((c) => (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityLabel={t.colors[c]}
              accessibilityState={{ checked: c === color }}
              onPress={() => setColor(c)}
              style={[styles.cell, colorCell]}
            >
              <View style={[styles.ring, c === color && { borderColor: colors.ink }]}>
                <View style={[styles.dot, { backgroundColor: CATEGORY_COLOR[c].ink }]} />
              </View>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ gap: space.xs }}>
        <Text variant="strong">{t.icon}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t.icon} style={styles.grid}>
          {CATEGORY_ICONS.map((i) => {
            const on = i === icon;
            return (
              <Pressable
                key={i}
                accessibilityRole="radio"
                accessibilityLabel={t.icons[i]}
                accessibilityState={{ checked: on }}
                onPress={() => setPicked(i)}
                style={[
                  styles.cell,
                  iconCell,
                  on && {
                    borderColor: colors.ink,
                    backgroundColor: CATEGORY_COLOR[color].tint,
                  },
                ]}
              >
                <CategoryIcon
                  icon={i}
                  size={22}
                  color={on ? CATEGORY_COLOR[color].ink : colors.inkSecondary}
                />
              </Pressable>
            );
          })}
        </View>
        {alike && (
          <Text variant="meta" color={colors.inkSecondary} accessibilityLiveRegion="polite">
            {t.looksLike(categoryLabel(alike))}
          </Text>
        )}
      </View>
    </Sheet>
  );
}

const GRID_OUTSET = space.s + 4;

const styles = StyleSheet.create({
  nameRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s + 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -GRID_OUTSET },
  cell: {
    height: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  ring: {
    padding: 2,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  dot: { width: 28, height: 28, borderRadius: 999 },
});
