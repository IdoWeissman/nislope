import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import {
  categoryOptions,
  filterSummary,
  isFiltered,
  NO_FILTER,
  whoseOptions,
  type ExpenseFilter,
  type FilterableExpense,
  type TripCategory,
} from '../lib/shared';
import { colors, font, radius, space, text, TOUCH } from '../theme/tokens';
import { CATEGORY_COLOR, CategoryIcon, expenseLook } from './CategoryIcon';
import { CloseIcon, SearchIcon } from './Icons';
import { PickerField } from './PickerField';
import { Text } from './Text';
import { useMessages } from '../lib/language';
import { useReduceMotion } from '../lib/useReduceMotion';

/**
 * The expense list's filters on the phone (rules §2 · 05 · Filters, App Expenses): a search field,
 * the category pills in one row that scrolls sideways, **Whose expenses** (everyone's or by who
 * paid; Group tab only), then while anything is filtered what the list adds up to (on Mine only
 * how many) and **Clear filters**.
 * The same rules as the web's (apps/web/src/lib/expenseFilters.ts).
 */
export function ExpenseFilters({
  expenses,
  shown,
  filter,
  onChange,
  viewerId,
  currency,
  mine = false,
  categories: own,
}: {
  expenses: readonly FilterableExpense[];
  shown: readonly FilterableExpense[];
  filter: ExpenseFilter;
  onChange: (next: ExpenseFilter) => void;
  viewerId: string;
  currency: string;
  /** The Mine tab: no "Whose expenses", and the summary only counts. */
  mine?: boolean;
  /** The trip's own categories, for their icons and colours. */
  categories: readonly TripCategory[];
}) {
  const m = useMessages().expenses;
  const set = (patch: Partial<ExpenseFilter>) => onChange({ ...filter, ...patch });
  const categories = categoryOptions(expenses, filter, viewerId);
  // One category alone is nothing to choose between; the chosen one always stays.
  const showPills =
    categories.filter((c) => c.value && c.count > 0).length > 1 || filter.category !== '';

  // The chosen pill can be out of sight, most of all when Spending stats chose it.
  const track = useRef<ComponentRef<typeof ScrollView>>(null);
  const places = useRef(new Map<string, { x: number; width: number }>());
  const [trackWidth, setTrackWidth] = useState(0);
  const show = useCallback(
    (value: string, animated: boolean) => {
      const at = places.current.get(value);
      if (!at || !trackWidth) return;
      track.current?.scrollTo({ x: Math.max(0, at.x - (trackWidth - at.width) / 2), animated });
    },
    [trackWidth],
  );
  const reduceMotion = useReduceMotion();
  useEffect(
    () => show(filter.category, !reduceMotion.current),
    [filter.category, show, reduceMotion],
  );

  return (
    <View style={styles.wrap}>
      <View>
        <View style={styles.searchIcon} pointerEvents="none">
          <SearchIcon size={16} color={colors.inkMuted} />
        </View>
        <TextInput
          value={filter.query}
          onChangeText={(query) => set({ query: query.replace(/\n/g, ' ') })}
          placeholder={m.searchExpenses}
          accessibilityLabel={m.searchExpenses}
          placeholderTextColor={colors.inkMuted}
          selectionColor={colors.accent}
          returnKeyType="search"
          // Multiline so it wraps instead of scrolling sideways: on Android a text field that can
          // scroll keeps a swipe that starts on it, and the screen wouldn't scroll (a long query,
          // or the placeholder at large text). Enter still searches instead of adding a line.
          multiline
          submitBehavior="blurAndSubmit"
          autoCorrect={false}
          style={styles.search}
        />
        {filter.query !== '' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={m.clearSearch}
            onPress={() => set({ query: '' })}
            style={styles.clear}
          >
            <CloseIcon size={16} color={colors.inkMuted} />
          </Pressable>
        )}
      </View>

      {showPills && (
        <ScrollView
          ref={track}
          horizontal
          onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
          showsHorizontalScrollIndicator={false}
          accessibilityLabel={m.byCategory}
          style={styles.pillTrack}
          contentContainerStyle={styles.pills}
        >
          {categories.map((c) => {
            const on = c.value === filter.category;
            if (c.value && c.count === 0 && !on) return null;
            const look = c.value ? expenseLook(c.value, own) : null;
            return (
              <Pressable
                key={c.value || 'all'}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={m.app.pillLabel(c.label, c.count)}
                onPress={() => set({ category: c.value })}
                onLayout={(e) => {
                  places.current.set(c.value, e.nativeEvent.layout);
                  if (on) show(c.value, false);
                }}
                style={[styles.pill, on && styles.pillOn]}
              >
                {look && (
                  <CategoryIcon
                    icon={look.icon}
                    size={16}
                    color={on ? colors.surface : CATEGORY_COLOR[look.color].ink}
                  />
                )}
                <Text variant="ui" color={on ? colors.surface : colors.ink} style={styles.bold}>
                  {c.label}
                </Text>
                <Text variant="meta" color={on ? colors.signInkSoft : colors.inkMuted}>
                  {c.count}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {!mine && (
        <PickerField
          label={m.whose}
          value={filter.whose}
          options={whoseOptions(expenses, viewerId)}
          onChange={(whose) => set({ whose })}
        />
      )}

      {isFiltered(filter) && (
        <View style={styles.summary} accessibilityLiveRegion="polite">
          <Text
            variant="meta"
            color={colors.inkSecondary}
            style={{ flex: 1 }}
            accessibilityLabel={m.app.shownOf(shown.length, expenses.length)}
          >
            {mine
              ? m.ofTotal(shown.length, expenses.length)
              : filterSummary(shown, expenses.length, currency)}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => onChange(NO_FILTER)}
            style={styles.clearAll}
          >
            <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
              {m.clearFilters}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.m - 4, paddingHorizontal: space.m, paddingBottom: space.m - 4 },
  bold: { fontFamily: font.bold },
  searchIcon: {
    position: 'absolute',
    left: 14,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    zIndex: 1,
  },
  search: {
    minHeight: 48,
    paddingVertical: space.s + 4,
    textAlignVertical: 'center',
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    paddingLeft: 38,
    paddingRight: 48,
    fontFamily: font.regular,
    fontSize: text.body,
    color: colors.ink,
  },
  clear: {
    position: 'absolute',
    right: 2,
    top: 0,
    bottom: 0,
    width: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillTrack: { marginHorizontal: -space.m, flexGrow: 0 },
  pills: { gap: space.s, paddingHorizontal: space.m },
  pill: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.m,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.surface,
  },
  pillOn: { backgroundColor: colors.sign, borderColor: colors.sign },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  clearAll: {
    minHeight: TOUCH,
    justifyContent: 'center',
    paddingHorizontal: space.s,
    marginVertical: -space.s,
    marginRight: -space.s,
  },
});
