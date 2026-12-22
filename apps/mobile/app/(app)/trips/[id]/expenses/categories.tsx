import { useApolloClient, useMutation } from '@apollo/client/react';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../../../../src/components/Button';
import { CategoryTile } from '../../../../../src/components/CategoryIcon';
import { CategorySheet } from '../../../../../src/components/expenses/CategorySheet';
import { ChevronLeftIcon, PencilIcon, TrashIcon } from '../../../../../src/components/Icons';
import { ConfirmSheet } from '../../../../../src/components/Sheet';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../src/components/States';
import { Text } from '../../../../../src/components/Text';
import { useToast } from '../../../../../src/components/Toast';
import { graphql } from '../../../../../src/gql';
import { messageFromError } from '../../../../../src/lib/errors';
import { useMessages } from '../../../../../src/lib/language';
import {
  categoryLabel,
  categoryLook,
  USUAL_CATEGORIES,
  type TripCategory,
} from '../../../../../src/lib/shared';
import { useTrip } from '../../../../../src/lib/trip';
import { useTripCategories } from '../../../../../src/lib/tripCategories';
import { colors, font, radius, space, TOUCH } from '../../../../../src/theme/tokens';

export const RemoveCategoryDocument = graphql(`
  mutation RemoveCategory($id: ID!) {
    deleteTripCategory(id: $id)
  }
`);

/**
 * Categories on the phone (rules §2 · 05 · Categories): the trip's own, which editors add, change
 * and delete, then the usual five every trip has. Opened from the expense list's heading;
 * `?new=1` opens it with New category up (links and PR screenshots).
 */
export default function CategoriesScreen() {
  const { trip, canEdit } = useTrip();
  const all = useMessages();
  const t = all.categories;
  const toast = useToast();
  const client = useApolloClient();
  const params = useLocalSearchParams<{ new?: string }>();
  const { categories, loading, error, refetch } = useTripCategories(trip.id);
  const [editing, setEditing] = useState<TripCategory | 'new' | null>(
    params.new && canEdit ? 'new' : null,
  );
  const [deleting, setDeleting] = useState<TripCategory | null>(null);
  const [remove, { loading: removing }] = useMutation(RemoveCategoryDocument);
  const back = () =>
    router.dismissTo({ pathname: '/trips/[id]/expenses', params: { id: trip.id } });

  async function confirmDelete(category: TripCategory) {
    try {
      await remove({ variables: { id: category.id } });
    } catch (err) {
      toast(messageFromError(err), 'error');
      return;
    }
    await client.refetchQueries({ include: 'active' }).catch(() => undefined);
    setDeleting(null);
    toast(t.deleted(category.name));
  }

  const own = categories ?? [];
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" onPress={back} style={styles.back}>
          <ChevronLeftIcon size={18} color={colors.accentStrong} />
          <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
            {all.expenses.title}
          </Text>
        </Pressable>
        <View style={{ gap: space.xs }}>
          <Text variant="headline" accessibilityRole="header">
            {t.title}
          </Text>
          <Text variant="ui" color={colors.inkSecondary}>
            {t.intro}
          </Text>
        </View>
        <View style={styles.card}>
          <Text variant="title" accessibilityRole="header">
            {t.own}
          </Text>
          {loading && !categories ? (
            <Skeleton style={{ height: 112, borderRadius: radius.control }} />
          ) : !categories ? (
            error && <ErrorBlock message={t.loadFailed} onRetry={() => void refetch()} />
          ) : own.length === 0 ? (
            <EmptyBlock message={t.none} />
          ) : (
            <View>
              {own.map((c) => (
                <View key={c.id} style={styles.row}>
                  <CategoryTile look={c} />
                  <Text variant="ui" style={[styles.semibold, { flex: 1 }]}>
                    {c.name}
                  </Text>
                  {canEdit && (
                    <View style={{ flexDirection: 'row' }}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t.edit(c.name)}
                        onPress={() => setEditing(c)}
                        style={styles.iconBtn}
                      >
                        <PencilIcon size={16} color={colors.inkMuted} />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t.delete(c.name)}
                        onPress={() => setDeleting(c)}
                        style={styles.iconBtn}
                      >
                        <TrashIcon size={16} color={colors.inkMuted} />
                      </Pressable>
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}
          {canEdit && categories && (
            <Button testID="category-new" label={t.add} onPress={() => setEditing('new')} />
          )}
        </View>
        <View style={styles.card}>
          <Text variant="title" accessibilityRole="header">
            {t.usual}
          </Text>
          <View style={styles.usual}>
            {USUAL_CATEGORIES.map((c) => (
              <View key={c} style={styles.usualItem}>
                <CategoryTile look={categoryLook(c, [])} size="sm" />
                <Text variant="ui">{categoryLabel(c)}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
      {editing && (
        <CategorySheet
          tripId={trip.id}
          categories={own}
          category={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(name) => {
            toast(editing === 'new' ? t.added(name) : t.updated);
            setEditing(null);
          }}
        />
      )}
      {deleting && (
        <ConfirmSheet
          title={t.deleteTitle}
          body={t.deleteBody(deleting.name)}
          confirmLabel={t.deleteConfirm}
          busy={removing}
          onConfirm={() => void confirmDelete(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, paddingBottom: space.xl, gap: space.m },
  bold: { fontFamily: font.bold },
  semibold: { fontFamily: font.semibold },
  back: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
  },
  card: {
    gap: space.m - 4,
    padding: space.m,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  iconBtn: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  usual: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.s + 4 },
  usualItem: { flexDirection: 'row', alignItems: 'center', gap: space.s },
});
