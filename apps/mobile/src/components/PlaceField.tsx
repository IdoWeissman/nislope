import { useApolloClient } from '@apollo/client/react';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { graphql } from '../gql';
import type { AppPlaceSearchQuery } from '../gql/graphql';
import { colors, font, radius, space } from '../theme/tokens';
import { PinIcon } from './Icons';
import { Text } from './Text';
import { useMessages } from '../lib/language';
import { TextField } from './TextField';

const AppPlaceSearchDocument = graphql(`
  query AppPlaceSearch($query: String!) {
    placeSearch(query: $query) {
      name
      region
      country
      countryCode
      label
      destination
      timeZone
      currency
    }
  }
`);

export type PlaceOption = AppPlaceSearchQuery['placeSearch'][number];

/**
 * Destination on the phone (rules §1.5 Place field): free text always works; from 2 characters it
 * suggests real places (debounced 250ms) through `placeSearch`, and picking one hands its zone and
 * currency to the form. The list sits in the flow under the field (48px rows: pin · name ·
 * region, country · currency), so the keyboard never hides it behind a popup.
 */
export function PlaceField({
  label,
  value,
  onChange,
  onPick,
  hint,
  error,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  onPick: (place: PlaceOption) => void;
  hint?: string;
  error?: string | null;
  placeholder?: string;
}) {
  const client = useApolloClient();
  // What the person typed (a pick fills the field but doesn't start a new search).
  const t = useMessages().itinerary.app;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ for: string; options: PlaceOption[] }>({
    for: '',
    options: [],
  });
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [open, setOpen] = useState(false);

  const searchable = query.trim().length >= 2;
  useEffect(() => {
    if (!searchable) return;
    let cancelled = false;
    const t = setTimeout(() => {
      setStatus('loading');
      client
        .query({ query: AppPlaceSearchDocument, variables: { query } })
        .then(({ data }) => {
          if (cancelled) return;
          setResults({ for: query, options: data?.placeSearch ?? [] });
          setStatus('idle');
        })
        .catch(() => {
          if (!cancelled) setStatus('error');
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [client, query, searchable]);

  const options = results.for === query ? results.options : [];
  const showList = open && searchable;
  const message =
    status === 'error'
      ? t.suggestionsDown
      : status === 'loading' && options.length === 0
        ? t.searching
        : results.for === query && options.length === 0
          ? t.noMatches
          : null;

  return (
    <View style={{ gap: space.s }}>
      <TextField
        label={label}
        value={value}
        placeholder={placeholder}
        error={error}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        onChangeText={(text) => {
          onChange(text);
          setQuery(text);
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onFocus={() => setOpen(true)}
      />
      {hint && !showList && (
        <Text variant="meta" color={colors.inkMuted}>
          {hint}
        </Text>
      )}
      {showList && (
        <View style={styles.list} accessibilityLiveRegion="polite">
          {message ? (
            <Text variant="meta" color={colors.inkMuted} style={styles.message}>
              {message}
            </Text>
          ) : (
            options.map((p, i) => (
              <Pressable
                key={`${p.label}-${i}`}
                accessibilityRole="button"
                accessibilityLabel={`${p.name}, ${[p.region, p.country].filter(Boolean).join(', ')}`}
                onPress={() => {
                  onPick(p);
                  setOpen(false);
                }}
                style={({ pressed }) => [
                  styles.row,
                  i > 0 && styles.rule,
                  pressed && { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <PinIcon size={18} color={colors.inkSecondary} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="ui" numberOfLines={1} style={styles.name}>
                    {p.name}
                  </Text>
                  <Text variant="meta" color={colors.inkMuted} numberOfLines={1}>
                    {[p.region, p.country].filter(Boolean).join(', ')}
                  </Text>
                </View>
                {p.currency ? (
                  <Text variant="meta" color={colors.inkMuted}>
                    {p.currency}
                  </Text>
                ) : null}
              </Pressable>
            ))
          )}
        </View>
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
  name: { fontFamily: font.semibold },
});
