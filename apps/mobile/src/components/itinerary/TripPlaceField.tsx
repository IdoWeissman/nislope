import { useApolloClient, useQuery } from '@apollo/client/react';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { graphql } from '../../gql';
import type { AppPlaceSuggestionsQuery } from '../../gql/graphql';
import { useMessages } from '../../lib/language';
import { colors, font, radius, space, TOUCH } from '../../theme/tokens';
import { CloseIcon, PinIcon } from '../Icons';
import { Text } from '../Text';
import { TextField } from '../TextField';

const AppPlaceSuggestionsDocument = graphql(`
  query AppPlaceSuggestions($tripId: ID!, $query: String!) {
    placeSuggestions(tripId: $tripId, query: $query) {
      googlePlaceId
      name
      address
      kind
    }
  }
`);

export const AppPlacesOnDocument = graphql(`
  query AppPlacesOn {
    maps {
      placesEnabled
    }
  }
`);

export type TripPlace = AppPlaceSuggestionsQuery['placeSuggestions'][number];

/**
 * A plan's "What" on the phone (rules §1.5 Place search, the web's PlaceSearchField): any title
 * works; from 2 characters it suggests real places near the trip, in the flow under the field.
 * Picking one fills the title and attaches the place, shown as a strip that can be taken off.
 */
export function TripPlaceField({
  tripId,
  label,
  value,
  onChange,
  place,
  onPick,
  error,
  placeholder,
}: {
  tripId: string;
  label: string;
  value: string;
  onChange: (text: string) => void;
  place: Pick<TripPlace, 'name' | 'address'> | null;
  onPick: (place: TripPlace | null) => void;
  error?: string | null;
  placeholder?: string;
}) {
  const t = useMessages().common.place;
  const client = useApolloClient();
  const enabled = Boolean(useQuery(AppPlacesOnDocument).data?.maps.placesEnabled);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ for: string; options: TripPlace[] }>({
    for: '',
    options: [],
  });
  const [failed, setFailed] = useState(false);

  const searchable = enabled && query.trim().length >= 2;
  useEffect(() => {
    if (!searchable) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      client
        .query({ query: AppPlaceSuggestionsDocument, variables: { tripId, query } })
        .then(({ data }) => {
          if (cancelled) return;
          setResults({ for: query, options: data?.placeSuggestions ?? [] });
          setFailed(false);
        })
        .catch(() => !cancelled && setFailed(true));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [client, query, searchable, tripId]);

  const options = searchable ? results.options : [];
  const message = failed
    ? t.searchFailed
    : results.for !== query
      ? options.length
        ? null
        : t.searchingPlaces
      : options.length
        ? null
        : t.noPlaces;

  return (
    <View style={{ gap: space.s }}>
      <TextField
        label={label}
        value={value}
        placeholder={placeholder}
        error={error}
        returnKeyType="done"
        onChangeText={(text) => {
          onChange(text);
          setQuery(text);
        }}
      />
      {searchable && (
        <View style={styles.list} accessibilityLiveRegion="polite">
          {message ? (
            <Text variant="meta" color={colors.inkMuted} style={styles.message}>
              {message}
            </Text>
          ) : (
            options.map((p, i) => (
              <Pressable
                key={p.googlePlaceId}
                accessibilityRole="button"
                accessibilityLabel={[p.name, p.kind, p.address].filter(Boolean).join(', ')}
                onPress={() => {
                  onPick(p);
                  onChange(p.name);
                  setQuery('');
                }}
                style={({ pressed }) => [
                  styles.row,
                  i > 0 && styles.rule,
                  pressed && { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <PinIcon size={18} color={colors.inkSecondary} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="ui" numberOfLines={1} style={{ fontFamily: font.semibold }}>
                    {p.name}
                  </Text>
                  <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
                    {[p.kind, p.address].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </Pressable>
            ))
          )}
        </View>
      )}
      {place ? (
        <View style={styles.picked}>
          <PinIcon size={16} color={colors.accentStrong} />
          <Text
            variant="meta"
            color={colors.accentStrong}
            numberOfLines={2}
            style={{ flex: 1, fontFamily: font.semibold }}
          >
            {[place.name, place.address].filter(Boolean).join(' · ')}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.remove(place.name)}
            onPress={() => onPick(null)}
            style={styles.off}
          >
            <CloseIcon size={16} color={colors.accentStrong} />
          </Pressable>
        </View>
      ) : (
        enabled &&
        !searchable &&
        !error && (
          <Text variant="meta" color={colors.inkMuted}>
            {t.hint}
          </Text>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  message: { padding: space.m - 4 },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m - 4,
    paddingHorizontal: space.m - 4,
    paddingVertical: space.xs,
  },
  rule: { borderTopWidth: 1, borderTopColor: colors.border },
  picked: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingStart: space.m - 4,
    borderRadius: radius.control,
    backgroundColor: colors.accentTint,
  },
  off: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
