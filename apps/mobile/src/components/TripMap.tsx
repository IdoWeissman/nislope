import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { mapsUrl, type MapSection, type MapStop } from '../lib/mapStops';
import { colors, font, radius, space, TOUCH } from '../theme/tokens';
import { MapCanvas } from './MapCanvas';
import { MapMark } from './MapMark';
import { EmptyBlock } from './States';
import { Text } from './Text';

/**
 * The chosen day on a map (rules M1–M4 · App Itinerary · Map): the map, then the same places as a
 * list, which is the accessible way in. Selecting a row (or a pin) highlights both and offers
 * Place details (when `onOpenPlace` is given) and Open in Google Maps.
 */
export function TripMap({
  stops,
  sections,
  offMap,
  onOpenPlace,
}: {
  stops: MapStop[];
  sections: MapSection[];
  offMap: number;
  onOpenPlace?: (stop: MapStop) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const { height } = useWindowDimensions();

  if (stops.length === 0)
    return (
      <View style={{ gap: space.s }}>
        <EmptyBlock message="Nothing on the map for this day yet. Add a plan or propose an idea with a real place, and it shows up here." />
        {offMap > 0 && <OffMap count={offMap} />}
      </View>
    );

  return (
    <View style={{ gap: space.m }}>
      <View style={{ gap: space.s }}>
        <MapCanvas
          stops={stops}
          selected={selected}
          onSelect={setSelected}
          height={Math.max(320, Math.round(height * 0.5))}
        />
        <Text variant="meta" color={colors.inkMuted}>
          {stops.some((s) => s.kind === 'stop')
            ? 'Plates number the day’s stops in time order.'
            : 'Nothing on this day has a place yet.'}
        </Text>
      </View>

      <View style={styles.panel} accessibilityLabel="Places on the map">
        {sections.map((sec, si) => (
          <View key={sec.id} style={si > 0 && styles.divided}>
            <Text
              variant="label"
              color={colors.inkMuted}
              accessibilityRole="header"
              style={styles.sectionHead}
            >
              {sec.label.toUpperCase()}
            </Text>
            {sec.stops.map((s) => {
              const on = selected === s.key;
              const meta = [s.time, s.code && `Booked · ${s.code}`].filter(Boolean).join(' · ');
              return (
                <View key={s.key} style={on && { backgroundColor: colors.accentTint }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${s.kind === 'stop' ? `Stop ${s.mark}: ` : ''}${s.title}${meta ? `, ${meta}` : ''}`}
                    onPress={() => setSelected(s.key)}
                    style={styles.row}
                  >
                    <MapMark stop={s} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text variant="ui" numberOfLines={1} style={{ fontFamily: font.semibold }}>
                        {s.title}
                      </Text>
                      {meta ? (
                        <Text variant="meta" color={colors.inkMuted}>
                          {meta}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                  {on && (
                    <View style={styles.links}>
                      {onOpenPlace && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Place details for ${s.title}`}
                          onPress={() => onOpenPlace(s)}
                          style={styles.open}
                        >
                          <Text
                            variant="ui"
                            color={colors.accentStrong}
                            style={{ fontFamily: font.bold }}
                          >
                            Place details
                          </Text>
                        </Pressable>
                      )}
                      <Pressable
                        accessibilityRole="link"
                        accessibilityLabel={`Open ${s.title} in Google Maps`}
                        onPress={() => void Linking.openURL(mapsUrl(s.place, s.title))}
                        style={styles.open}
                      >
                        <Text
                          variant="ui"
                          color={colors.accentStrong}
                          style={{ fontFamily: font.bold }}
                        >
                          Open in Google Maps
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        ))}
      </View>
      {offMap > 0 && <OffMap count={offMap} />}
    </View>
  );
}

function OffMap({ count }: { count: number }) {
  return (
    <Text variant="meta" color={colors.inkMuted}>
      {count} {count === 1 ? 'plan has' : 'plans have'} no place yet, so{' '}
      {count === 1 ? 'it isn’t' : 'they aren’t'} on the map. Pick a place for it on the web.
    </Text>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.surface, borderRadius: radius.card, paddingBottom: space.xs },
  divided: { borderTopWidth: 1, borderTopColor: colors.border },
  sectionHead: { paddingHorizontal: space.m, paddingTop: space.m - 4, paddingBottom: space.xs },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    paddingHorizontal: space.m - 4,
    paddingVertical: space.xs,
  },
  // Lines up under the title, past the 52px plate.
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.l,
    paddingLeft: space.m - 4 + 52 + space.m - 4,
    paddingRight: space.m,
  },
  open: { minHeight: TOUCH, justifyContent: 'center' },
});
