import type { ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import type { MobilePlanFragment } from '../../gql/graphql';
import { formatMoney, toNumber } from '../../lib/format';
import { useMessages } from '../../lib/language';
import { activityDirections, asksWho, linkText, whenText } from '../../lib/shared';
import { useTrip } from '../../lib/trip';
import { colors, font, space, TOUCH } from '../../theme/tokens';
import { Button } from '../Button';
import { ExternalIcon } from '../Icons';
import { PickerField } from '../PickerField';
import { Sheet } from '../Sheet';
import { Text } from '../Text';
import { IssueNotes, type PlanIssue } from './IssueNotes';
import { dayOptions, firstDayAhead, UNPLANNED, type PlanDay } from './planDays';
import { AnswerButtons, useAnswer, WhosJoining } from './WhosJoining';

/** An opened plan (rules M1–M4 · App Itinerary): everything about it, Edit, Move and Remove. */
export function PlanSheet({
  plan: p,
  days,
  today,
  dayId,
  dayTitle,
  canEdit,
  movable,
  over,
  removing,
  failed,
  issues,
  onEdit,
  onChangeTime,
  onMove,
  onRemove,
  onOpenPlace,
  onOpenBooking,
  onClose,
}: {
  plan: MobilePlanFragment;
  days: PlanDay[];
  today: string;
  dayId: string;
  dayTitle: string;
  canEdit: boolean;
  /** A booked plan moves with its booking, and a finished one stays where it happened. */
  movable: boolean;
  /** Its day is over: who joined is a record now. */
  over: boolean;
  removing: boolean;
  /** Why Remove didn't work. */
  failed?: string | null;
  /** What doesn't work about it, or could be better. */
  issues: readonly PlanIssue[];
  onEdit: () => void;
  /** When its part of the day has a problem: straight to another time. */
  onChangeTime?: () => void;
  onMove: (dayId: string) => void;
  onRemove: () => void;
  onOpenPlace?: () => void;
  onOpenBooking?: () => void;
  onClose: () => void;
}) {
  const msgs = useMessages();
  const it = msgs.itinerary;
  const t = it.sheet;
  const { trip } = useTrip();
  const directions = activityDirections(p);
  const minutes = p.durationMinutes;
  const group = asksWho(p, trip.members.length);
  const asks = group && !over;
  const answer = useAnswer(p);
  const manage = canEdit && (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      <Button
        variant="destructive"
        label={t.remove}
        busy={removing}
        onPress={onRemove}
        style={{ flex: 1 }}
      />
      <Button
        variant={asks ? 'secondary' : 'primary'}
        label={t.edit}
        onPress={onEdit}
        style={{ flex: 1 }}
      />
    </View>
  );
  return (
    <Sheet
      title={p.title}
      onClose={onClose}
      // the common answer sits within thumb's reach; managing the plan comes after it
      footer={asks ? <AnswerButtons plan={p} answer={answer} /> : manage}
    >
      <IssueNotes issues={issues} />
      {onChangeTime && (
        <Button variant="secondary" label={it.dayPlan.changeTime} onPress={onChangeTime} />
      )}
      {group && (
        <WhosJoining plan={p} over={over} onClear={asks ? () => answer.give(null) : undefined} />
      )}
      <Row label={t.when}>
        <Text variant="strong">
          {dayTitle} · {whenText(p) ?? it.anyTime}
        </Text>
      </Row>
      {minutes ? (
        <Row label={t.takes}>
          <Text variant="strong">{it.plan.duration(Math.floor(minutes / 60), minutes % 60)}</Text>
        </Row>
      ) : null}
      {(p.location || onOpenPlace) && (
        <Row label={t.where}>
          {p.location ? <Text variant="strong">{p.location}</Text> : null}
          <View style={styles.links}>
            {onOpenPlace && <LinkText label={it.placeDetails} onPress={onOpenPlace} />}
            {directions && (
              <LinkText
                external
                label={msgs.overview.directions}
                a11y={`${msgs.overview.directions}${t.directionsFor(p.title)}`}
                onPress={() => void Linking.openURL(directions)}
              />
            )}
          </View>
        </Row>
      )}
      {p.costPerPerson ? (
        <Row label={t.cost}>
          <Text variant="strong">
            {toNumber(p.costPerPerson) === 0
              ? it.free
              : it.perPerson(formatMoney(toNumber(p.costPerPerson), trip.currency))}
          </Text>
        </Row>
      ) : null}
      {p.description ? (
        <Row label={t.notes}>
          <Text>{p.description}</Text>
        </Row>
      ) : null}
      {p.link ? (
        <Row label={t.link}>
          <LinkText
            external
            label={linkText(p.link)}
            onPress={() => void Linking.openURL(p.link!)}
          />
        </Row>
      ) : null}
      {onOpenBooking && (
        <Row label={t.booking}>
          <LinkText label={t.openBooking} onPress={onOpenBooking} />
        </Row>
      )}
      <Row label={t.addedBy}>
        <Text variant="strong">{p.createdBy.name}</Text>
      </Row>
      {movable && (
        <PickerField
          label={it.moveToAnother}
          value=""
          placeholder={it.moveToPlaceholder}
          options={dayOptions(days, today).filter((o) => o.value !== (dayId || UNPLANNED))}
          openAt={firstDayAhead(days, today, dayId)}
          onChange={onMove}
        />
      )}
      {asks && manage}
      {failed ? (
        <Text variant="meta" color={colors.negativeInk} accessibilityRole="alert">
          {failed}
        </Text>
      ) : null}
    </Sheet>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 2 }}>
      <Text variant="meta" color={colors.inkMuted}>
        {label}
      </Text>
      {children}
    </View>
  );
}

function LinkText({
  label,
  a11y,
  external = false,
  onPress,
}: {
  label: string;
  a11y?: string;
  external?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={external ? 'link' : 'button'}
      accessibilityLabel={a11y ?? label}
      onPress={onPress}
      style={({ pressed }) => [styles.link, pressed && { opacity: 0.7 }]}
    >
      <Text
        variant="ui"
        color={colors.accentStrong}
        numberOfLines={1}
        style={{ fontFamily: font.bold, flexShrink: 1 }}
      >
        {label}
      </Text>
      {external && <ExternalIcon size={14} color={colors.accentStrong} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.l },
  // the 44px target reaches into the gaps around it, so the rows stay evenly spaced
  link: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginVertical: -space.s,
  },
});
