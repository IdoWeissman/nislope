import { StyleSheet, View } from 'react-native';
import { colors, font, space } from '../../theme/tokens';
import { AlertIcon, BulbIcon } from '../Icons';
import { Text } from '../Text';

export interface PlanIssue {
  message: string;
  activityId?: string | null;
  /** A problem (closed, no time to get there); otherwise advice. */
  blocking: boolean;
}

/**
 * What the day plan noticed, problems first (the web's IssueNotes, rules §2 · 03): a problem wears
 * the attention colour, advice is quiet, so it never reads as an error. `more` follows the last one.
 */
export function IssueNotes({ issues, more }: { issues: readonly PlanIssue[]; more?: string }) {
  if (!issues.length) return null;
  const sorted = [...issues].sort((a, b) => Number(b.blocking) - Number(a.blocking));
  return (
    <View style={{ gap: space.xs }}>
      {sorted.map((i, n) => (
        <View key={`${i.message}-${n}`} style={styles.note}>
          {i.blocking ? (
            <AlertIcon size={16} color={colors.attentionInk} />
          ) : (
            <BulbIcon size={16} color={colors.inkMuted} />
          )}
          <Text
            variant="meta"
            color={i.blocking ? colors.attentionInk : colors.inkSecondary}
            style={[{ flex: 1 }, i.blocking && { fontFamily: font.bold }]}
          >
            {i.message}
            {more && n === sorted.length - 1 ? ` ${more}` : ''}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s },
});
