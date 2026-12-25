import { useQuery } from '@apollo/client/react';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../../../../../src/components/Button';
import {
  ChevronLeftIcon,
  ExternalIcon,
  PinIcon,
  StarIcon,
} from '../../../../../../src/components/Icons';
import { EmptyBlock, ErrorBlock, Skeleton } from '../../../../../../src/components/States';
import { Text } from '../../../../../../src/components/Text';
import { graphql } from '../../../../../../src/gql';
import type { PlaceDetailViewQuery } from '../../../../../../src/gql/graphql';
import { todayIn } from '../../../../../../src/lib/format';
import { priceWords } from '../../../../../../src/lib/mapStops';
import { useTrip } from '../../../../../../src/lib/trip';
import { intlLocale } from '../../../../../../../web/src/lib/i18n/locale';
import { useMessages } from '../../../../../../src/lib/language';
import { colors, font, radius, space, TOUCH } from '../../../../../../src/theme/tokens';

export const PlaceDetailViewDocument = graphql(`
  query PlaceDetailView($tripId: ID!, $id: ID!) {
    place(tripId: $tripId, id: $id) {
      id
      details {
        name
        address
        kind
        rating
        ratingCount
        priceLevel
        openingHours
        openNow
        mapsUrl
        website
        photoUrl
        photoAuthors {
          name
          url
        }
      }
    }
  }
`);

type Details = NonNullable<NonNullable<PlaceDetailViewQuery['place']>['details']>;

/** "9:30 AM" stays on one line when the hours wrap (§1.6: times never wrap). */
const keepTimes = (line: string) => line.replace(/ (AM|PM)\b/g, '\u00a0$1');

/** Google lists the week from Monday; the day is the trip's, not the phone's. */
const weekdayIndex = (timeZone: string) =>
  (new Date(`${todayIn(timeZone)}T12:00:00Z`).getUTCDay() + 6) % 7;

/**
 * Place details on the phone (rules M1–M4 · App place details; the web's Place sheet, §1.5): a
 * stack screen over the Itinerary, opened from a day's row or a place on the map. Details come
 * live from Google each time (never stored: Google's terms), with the photo credit and the Google
 * Maps link the terms ask for.
 */
export default function PlaceDetailScreen() {
  const { placeId, title } = useLocalSearchParams<{ placeId: string; title?: string }>();
  const { trip } = useTrip();
  const it = useMessages().itinerary;
  const { data, loading, refetch } = useQuery(PlaceDetailViewDocument, {
    variables: { tripId: trip.id, id: placeId },
  });
  const [refreshing, setRefreshing] = useState(false);
  const d = data?.place?.details;

  const back = (
    <Pressable
      accessibilityRole="link"
      onPress={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: '/trips/[id]/itinerary', params: { id: trip.id } })
      }
      style={styles.back}
    >
      <ChevronLeftIcon size={16} color={colors.accentStrong} />
      <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
        {it.title}
      </Text>
    </Pressable>
  );

  let body: ReactNode;
  if (loading && !data) {
    body = (
      <View style={{ gap: space.m }} accessibilityLabel="Loading place details">
        {title ? (
          <Text variant="headline" accessibilityRole="header">
            {title}
          </Text>
        ) : (
          <Skeleton style={{ height: 32, width: '70%' }} />
        )}
        <Skeleton style={{ height: 200, borderRadius: radius.card }} />
        <Skeleton style={{ height: 20, width: '60%' }} />
        <Skeleton style={{ height: 20, width: '45%' }} />
        <Skeleton style={{ height: 48 }} />
      </View>
    );
  } else if (data && !data.place) {
    body = (
      <EmptyBlock message="This place isn't on the trip anymore. Someone may have changed the plan." />
    );
  } else if (!d) {
    body = (
      <>
        {title ? (
          <Text variant="headline" accessibilityRole="header">
            {title}
          </Text>
        ) : null}
        <ErrorBlock message={it.place.loadFailed} onRetry={() => void refetch()} />
      </>
    );
  } else {
    body = <Details d={d} timeZone={trip.timeZone} />;
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void refetch()
              .catch(() => undefined)
              .finally(() => setRefreshing(false));
          }}
        />
      }
    >
      {back}
      {body}
    </ScrollView>
  );
}

function Details({ d, timeZone }: { d: Details; timeZone: string }) {
  const [week, setWeek] = useState(false);
  const it = useMessages().itinerary;
  const todayAt = weekdayIndex(timeZone);
  const today = d.openingHours[todayAt];
  const hasFacts = d.kind != null || d.rating != null || d.priceLevel != null;

  return (
    <>
      <Text variant="headline" accessibilityRole="header">
        {d.name}
      </Text>

      {d.photoUrl && (
        <View style={{ gap: space.xs }}>
          <Image
            source={{ uri: d.photoUrl }}
            accessibilityLabel={it.place.photoOf(d.name)}
            style={styles.photo}
            resizeMode="cover"
          />
          {d.photoAuthors.length > 0 && (
            <View style={styles.credit}>
              <Text variant="meta" color={colors.inkMuted}>
                Photo:
              </Text>
              {d.photoAuthors.map((a) =>
                a.url ? (
                  <Pressable
                    key={a.name}
                    accessibilityRole="link"
                    onPress={() => void Linking.openURL(a.url!)}
                    hitSlop={12}
                  >
                    <Text
                      variant="meta"
                      color={colors.accentStrong}
                      style={{ textDecorationLine: 'underline' }}
                    >
                      {a.name}
                    </Text>
                  </Pressable>
                ) : (
                  <Text key={a.name} variant="meta" color={colors.inkMuted}>
                    {a.name}
                  </Text>
                ),
              )}
            </View>
          )}
        </View>
      )}

      <View style={styles.card}>
        {hasFacts && (
          <View style={styles.facts}>
            {d.kind && (
              <Text variant="ui" color={colors.inkSecondary}>
                {d.kind}
              </Text>
            )}
            {d.rating != null && (
              <View
                style={styles.rating}
                accessible
                accessibilityLabel={it.app.rated(
                  d.rating.toFixed(1),
                  d.ratingCount != null ? d.ratingCount.toLocaleString(intlLocale()) : null,
                )}
              >
                <StarIcon size={14} color={colors.accent} />
                <Text variant="ui" style={styles.bold}>
                  {d.rating.toFixed(1)}
                </Text>
                {d.ratingCount != null && (
                  <Text variant="ui" color={colors.inkMuted}>
                    ({d.ratingCount.toLocaleString(intlLocale())})
                  </Text>
                )}
              </View>
            )}
            {d.priceLevel != null && (
              <Text variant="ui" color={colors.inkSecondary}>
                {priceWords()[d.priceLevel]}
              </Text>
            )}
          </View>
        )}

        {(d.openNow != null || today) && (
          <View style={{ gap: space.xs }}>
            <Text variant="ui">
              {d.openNow != null && (
                <Text
                  variant="ui"
                  color={d.openNow ? colors.ink : colors.negativeInk}
                  style={styles.bold}
                >
                  {d.openNow ? it.place.openNow : it.place.closedNow}
                </Text>
              )}
              {today && (
                <Text variant="ui" color={colors.inkSecondary}>
                  {d.openNow != null && ' · '}
                  Today {keepTimes(today.replace(/^[^:]+:\s*/, ''))}
                </Text>
              )}
            </Text>
            {d.openingHours.length > 1 && (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: week }}
                  onPress={() => setWeek((w) => !w)}
                  style={styles.toggle}
                >
                  <Text variant="ui" color={colors.accentStrong} style={styles.bold}>
                    {week ? it.place.hideHours : it.place.allHours}
                  </Text>
                </Pressable>
                {week && (
                  <View style={{ gap: space.xs }}>
                    {d.openingHours.map((line, i) => (
                      <Text
                        key={line}
                        variant="meta"
                        color={i === todayAt ? colors.ink : colors.inkSecondary}
                        style={i === todayAt && styles.bold}
                      >
                        {keepTimes(line)}
                      </Text>
                    ))}
                  </View>
                )}
              </>
            )}
          </View>
        )}

        {d.address && (
          <View style={styles.address}>
            <PinIcon size={16} color={colors.inkSecondary} />
            <Text variant="ui" color={colors.inkSecondary} selectable style={{ flex: 1 }}>
              {d.address}
            </Text>
          </View>
        )}
      </View>

      <View style={{ gap: space.s }}>
        {d.mapsUrl && (
          <Button
            label={it.place.openInMaps}
            icon={<ExternalIcon size={16} color={colors.surface} />}
            accessibilityRole="link"
            onPress={() => void Linking.openURL(d.mapsUrl!)}
          />
        )}
        {d.website && (
          <Button
            variant="secondary"
            label={it.place.website}
            icon={<ExternalIcon size={16} color={colors.ink} />}
            accessibilityRole="link"
            onPress={() => void Linking.openURL(d.website!)}
          />
        )}
      </View>
      <Text variant="meta" color={colors.inkMuted}>
        {it.place.fromGoogle}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.m, paddingTop: space.s, paddingBottom: space.xl, gap: space.m },
  back: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    alignSelf: 'flex-start',
  },
  bold: { fontFamily: font.bold },
  photo: {
    width: '100%',
    height: 200,
    borderRadius: radius.card,
    backgroundColor: colors.surfaceMuted,
  },
  credit: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, alignItems: 'center' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.m,
    gap: space.m,
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space.m - 4,
    rowGap: space.xs,
  },
  rating: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  toggle: { minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start' },
  address: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s },
});
