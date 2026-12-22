import { useApolloClient, useMutation } from '@apollo/client/react';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { graphql } from '../../gql';
import { messageFromError } from '../../lib/errors';
import { useMessages } from '../../lib/language';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  MAX_CATEGORY_NAME,
  nextColor,
  type TripCategory,
} from '../../lib/shared';
import { colors, radius, space, TOUCH } from '../../theme/tokens';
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
  const [icon, setIcon] = useState(category?.icon ?? 'TAG');
  const [chosenColor, setColor] = useState(category?.color ?? null);
  // Not kept in state: a link can open this before the trip's categories have loaded.
  const color = chosenColor ?? nextColor(categories);
  const [problem, setProblem] = useState<string | null>(null);
  const [add, addState] = useMutation(NewCategoryDocument);
  const [update, updateState] = useMutation(ChangeCategoryDocument);
  const [refreshing, setRefreshing] = useState(false);
  const busy = addState.loading || updateState.loading || refreshing;

  async function save() {
    if (!name.trim()) {
      setProblem(t.nameEmpty);
      return;
    }
    const fields = { name, icon, color };
    let saved: string | undefined;
    try {
      saved = category
        ? (await update({ variables: { input: { id: category.id, ...fields } } })).data
            ?.updateTripCategory.name
        : (await add({ variables: { input: { tripId, ...fields } } })).data?.addTripCategory.name;
    } catch (err) {
      setProblem(messageFromError(err));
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
      footer={
        <Button
          testID="category-save"
          label={busy ? all.common.saving : category ? all.common.save : t.saveNew}
          busy={busy}
          onPress={() => void save()}
        />
      }
    >
      <View style={styles.nameRow}>
        <CategoryTile look={{ icon, color }} size="lg" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <TextField
            testID="category-name"
            label={t.name}
            value={name}
            onChangeText={(v) => {
              setName(v);
              setProblem(null);
            }}
            maxLength={MAX_CATEGORY_NAME}
            placeholder={t.namePlaceholder}
            error={problem}
          />
        </View>
      </View>
      <Text variant="meta" color={colors.inkMuted}>
        {category ? t.renames : t.everyoneSees}
      </Text>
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
              style={styles.cell}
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
                onPress={() => setIcon(i)}
                style={[
                  styles.cell,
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
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  nameRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.s + 4 },
  // Eight in a row, 44px each on a 360px phone.
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -(space.s + 4) },
  cell: {
    width: '12.5%',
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
