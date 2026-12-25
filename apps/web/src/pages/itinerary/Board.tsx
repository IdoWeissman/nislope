import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { GripIcon, PlusIcon } from '../../components/Icons';
import { intlLocale } from '../../lib/i18n/locale';
import { liveState, type LiveState } from '../../lib/bookings';
import { useMessages } from '../../lib/language';
import { ActivityCard } from './ActivityCard';
import { BookingCard, CarStrip, StayStrip } from './DayBookings';
import { DayCheck } from './DayCheck';
import { DayRouteLinks } from './DayRouteLinks';
import type { Day, DayPlan, ItineraryActivity, PlanIssue } from './queries';
import { routeOfDay } from './routeOfDay';
import { AwayLine, DoneFold, HiddenLine, NothingElse } from './DayParts';
import { dayRows, dayTimeline, entryKey, shownBookings, visibleItems, withEnds } from './timeline';
import { TripRibbon } from './TripRibbon';

export interface Column {
  id: string;
  label: string;
  sublabel: string;
  /** The itinerary day (absent for the Unplanned column). */
  day?: Day;
  isToday?: boolean;
  /** Already gone by at the destination. */
  isPast?: boolean;
}

type Items = Record<string, string[]>;

interface BoardProps {
  columns: Column[];
  items: Items;
  /** My plans: activities left out of sight. They stay in `items`, so drag positions stay true. */
  hidden: Set<string>;
  /** Activities the viewer said they're out of. */
  out: Set<string>;
  /** Turns My plans off. */
  onShowHidden: () => void;
  byId: Map<string, ItineraryActivity>;
  currency: string;
  avatarIndex: (userId: string) => number;
  canEdit: boolean;
  onItemsChange: (items: Items) => void;
  onMove: (activityId: string, columnId: string, position: number) => void;
  onAdd: (column: Column) => void;
  plans: Map<string, DayPlan>;
  plansLoading: boolean;
  getAround?: string;
  issuesById: Map<string, PlanIssue[]>;
  onOpenPlan: (column: Column) => void;
  /** Opens an activity: details, Edit, Remove. */
  onOpen: (activityId: string) => void;
  /** "HH:MM" at the destination, for today's done / now / next. */
  nowTime: string;
}

const findColumn = (items: Items, id: UniqueIdentifier) =>
  String(id) in items ? String(id) : Object.keys(items).find((k) => items[k]!.includes(String(id)));

const isRtl = () => document.documentElement.dir === 'rtl';
const jump = (): ScrollBehavior =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

/**
 * Only the day under the card counts: a tall neighbouring column's cards can otherwise be nearer
 * than a short day's own, and the card lands on the wrong day.
 */
const withinDay: CollisionDetection = (args) => {
  const x = args.collisionRect.left + args.collisionRect.width / 2;
  const inDay = args.droppableContainers.filter((c) => {
    const r = args.droppableRects.get(c.id);
    return r && x >= r.left && x <= r.right;
  });
  return closestCorners(inDay.length ? { ...args, droppableContainers: inDay } : args);
};

/** "Sun, May" beside the day numeral (Intl alone would give "May Sun"). */
const weekdayMonth = (d: Date) => {
  const locale = intlLocale();
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const month = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  return `${weekday.format(d)}, ${month.format(d)}`;
};

/** Day columns with drag-and-drop (pointer + keyboard). Each day reads in time order. */
export function Board({
  columns,
  items,
  hidden,
  out,
  onShowHidden,
  byId,
  currency,
  avatarIndex,
  canEdit,
  onItemsChange,
  onMove,
  onAdd,
  plans,
  plansLoading,
  getAround,
  issuesById,
  onOpenPlan,
  onOpen,
  nowTime,
}: BoardProps) {
  const t = useMessages().itinerary;
  const drag = t.drag;
  const [activeId, setActiveId] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Items | null>(null);
  // Left and Right always mean the next day over, the way the days read; Up and Down reorder.
  const keyboardMove: KeyboardCoordinateGetter = (event, args) => {
    if (event.code !== 'ArrowLeft' && event.code !== 'ArrowRight')
      return sortableKeyboardCoordinates(event, args);
    event.preventDefault();
    const { active, over, droppableRects, collisionRect } = args.context;
    const from = findColumn(items, over?.id ?? active!.id);
    const step = (event.code === 'ArrowRight') !== isRtl() ? 1 : -1;
    const to = columns[columns.findIndex((c) => c.id === from) + step];
    const rect = to && droppableRects.get(to.id);
    if (!rect || !collisionRect) return undefined;
    // the scroller follows, so a day off screen comes into view
    scroller.current
      ?.querySelector(`[data-column="${to.id}"]`)
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    return {
      x: rect.left + (rect.width - collisionRect.width) / 2,
      y: Math.min(
        Math.max(args.currentCoordinates.y, rect.top),
        rect.bottom - collisionRect.height,
      ),
    };
  };
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardMove }),
  );

  // --- horizontal scrolling: the trip ribbon shows which days are in view and jumps to any day ---
  const scroller = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState<Set<string>>(new Set());
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    // Rects, not offsets: right to left, scrollLeft counts down from 0.
    const { left, right } = el.getBoundingClientRect();
    const seen = new Set<string>();
    el.querySelectorAll<HTMLElement>('[data-column]').forEach((col) => {
      // at least ~a third of the column visible
      const r = col.getBoundingClientRect();
      if (r.right - 96 > left && r.left + 96 < right) seen.add(col.dataset.column!);
    });
    setInView((prev) =>
      prev.size === seen.size && [...seen].every((x) => prev.has(x)) ? prev : seen,
    );
  }, []);
  const todayId = columns.find((c) => c.isToday)?.id;
  const scrollToColumn = useCallback((id: string, behavior: ScrollBehavior = jump()) => {
    const el = scroller.current;
    const col = el?.querySelector<HTMLElement>(`[data-column="${id}"]`);
    if (!el || !col) return;
    const box = el.getBoundingClientRect();
    const at = col.getBoundingClientRect();
    el.scrollBy({ left: isRtl() ? at.right - box.right : at.left - box.left, behavior });
  }, []);
  useEffect(() => {
    if (todayId) scrollToColumn(todayId, 'auto');
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [todayId, scrollToColumn, measure]);

  /** Shows a day and puts focus on its heading. */
  const goToDay = (id: string) => {
    scrollToColumn(id);
    scroller.current
      ?.querySelector<HTMLElement>(`[data-column="${id}"] h2`)
      ?.focus({ preventScroll: true });
  };
  const start = columns.find((c) => c.isToday) ?? columns.find((c) => c.day) ?? columns[0];

  // --- screen-reader announcements in the user's terms (never raw ids) ---
  const title = (id: UniqueIdentifier) => byId.get(String(id))?.title ?? drag.activity;
  const dayName = (colId: string | undefined) => {
    const c = columns.find((x) => x.id === colId);
    return c ? (c.day ? `${c.label}, ${c.sublabel}` : c.label) : drag.noDay;
  };
  const position = (id: UniqueIdentifier) => {
    const col = findColumn(items, id);
    const list = col ? items[col]!.filter((x) => !hidden.has(x)) : [];
    return drag.position(dayName(col), list.indexOf(String(id)) + 1, list.length);
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => drag.pickedUp(title(active.id), position(active.id)),
    onDragOver: ({ active, over }) =>
      over
        ? drag.over(title(active.id), dayName(findColumn(items, over.id)))
        : drag.notOver(title(active.id)),
    onDragEnd: ({ active, over }) =>
      over
        ? drag.dropped(title(active.id), dayName(findColumn(items, over.id)))
        : drag.droppedNowhere(title(active.id)),
    onDragCancel: ({ active }) =>
      drag.cancelled(
        title(active.id),
        dayName(snapshot ? findColumn(snapshot, active.id) : undefined),
      ),
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    setSnapshot(items);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const from = findColumn(items, active.id);
    const to = findColumn(items, over.id);
    if (!from || !to || from === to) return;
    const target = items[to]!;
    const overIndex = target.indexOf(String(over.id));
    const index = overIndex >= 0 ? overIndex : target.length;
    onItemsChange({
      ...items,
      [from]: items[from]!.filter((x) => x !== active.id),
      [to]: [...target.slice(0, index), String(active.id), ...target.slice(index)],
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id);
    setActiveId(null);
    const col = findColumn(items, id);
    if (!over || !col || !snapshot) {
      if (snapshot) onItemsChange(snapshot);
      return;
    }
    let next = items;
    const overIndex = items[col]!.indexOf(String(over.id));
    const curIndex = items[col]!.indexOf(id);
    if (overIndex >= 0 && overIndex !== curIndex) {
      next = { ...items, [col]: arrayMove(items[col]!, curIndex, overIndex) };
      onItemsChange(next);
    }
    const finalIndex = next[col]!.indexOf(id);
    const origCol = findColumn(snapshot, id);
    if (origCol === col && snapshot[col]!.indexOf(id) === finalIndex) return; // no-op
    onMove(id, col, finalIndex);
  };

  const active = activeId ? byId.get(activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={withinDay}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: drag.instructions },
      }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null);
        if (snapshot) onItemsChange(snapshot);
      }}
    >
      {start && (
        // Past the ribbon and the days gone by, straight to the day that matters.
        <button
          type="button"
          onClick={() => goToDay(start.id)}
          className="sr-only rounded-control bg-sign px-4 text-sm font-bold text-white focus:not-sr-only focus:mb-3 focus:min-h-11 focus:px-4"
        >
          {t.skipToDay(start.isToday ? t.today : start.label)}
        </button>
      )}
      <div className="mb-4">
        <TripRibbon
          columns={columns}
          items={visibleItems(items, hidden)}
          byId={byId}
          active={inView}
          mode="scroll"
          // keyboard and screen-reader users land on the day too
          onPick={goToDay}
        />
      </div>
      <div ref={scroller} onScroll={measure} className="relative overflow-x-auto pb-2">
        {/* trailing padding so the last column never sits flush against the edge */}
        <div className="flex w-max items-start gap-4 pe-8">
          {columns.map((c) => {
            const bookings = c.day ? shownBookings(c.day) : [];
            const all = items[c.id] ?? [];
            const shown = all.filter((id) => !hidden.has(id));
            const rows = dayRows(
              withEnds(
                dayTimeline(all, (id) => byId.get(id), bookings),
                c.day,
                byId,
              ),
              c,
              nowTime,
              out,
              hidden,
            );
            // the other days' are in their day plan: a planned day is read here, not walked
            const way = c.isToday
              ? routeOfDay({ rows, day: c.day, isToday: true, byId, outIds: out, getAround })
              : null;
            const folds = (r: (typeof rows)[number]) => !!c.isToday && r.state === 'done';
            const over = rows.filter(folds);
            const rest = rows.filter((r) => !folds(r));
            const away = (r: (typeof rows)[number]) =>
              r.state === 'now' && r.entry.kind === 'activity' && out.has(r.entry.id);
            const ids = rest.flatMap((r) =>
              r.entry.kind === 'activity' && !away(r) ? [r.entry.id] : [],
            );
            const card = (r: (typeof rows)[number]) => {
              const { entry: e, state } = r;
              const pill = liveState(state);
              const done = state === 'done';
              if (e.kind === 'booking')
                return (
                  <BookingCard key={entryKey(e.entry)} entry={e.entry} state={pill} done={done} />
                );
              const a = byId.get(e.id);
              if (!a) return null;
              if (away(r))
                return (
                  <AwayLine key={e.id} title={a.title} end={e.end} onOpen={() => onOpen(a.id)} />
                );
              // folded away, so nothing can be dropped on it
              if (c.isToday && done)
                return (
                  <ActivityCard
                    key={e.id}
                    activity={a}
                    currency={currency}
                    avatarIndex={avatarIndex(a.createdBy.id)}
                    done
                    onOpen={() => onOpen(a.id)}
                  />
                );
              return (
                <SortableCard
                  key={e.id}
                  activity={a}
                  currency={currency}
                  avatarIndex={avatarIndex(a.createdBy.id)}
                  // A booked plan moves with its booking; a finished one stays where it happened.
                  disabled={!canEdit || !!a.booking || done}
                  done={done}
                  onOpen={() => onOpen(a.id)}
                  issues={issuesById.get(a.id)}
                  state={pill}
                />
              );
            };
            return (
              <DayColumn
                key={c.id}
                column={c}
                ids={ids}
                empty={all.length === 0 && bookings.length === 0}
                hiddenCount={all.length - shown.length}
                onShowHidden={onShowHidden}
                canEdit={canEdit}
                onAdd={() => onAdd(c)}
                check={
                  <>
                    {/* it sums up the group's day, so it doesn't fit a day with plans left out */}
                    {c.day && all.length === shown.length && (
                      <DayCheck
                        plan={plans.get(c.id)}
                        loading={plansLoading}
                        dayName={`${c.label}, ${c.sublabel}`}
                        onOpen={() => onOpenPlan(c)}
                      />
                    )}
                    {way && <DayRouteLinks {...way} today />}
                  </>
                }
              >
                {rest.map(card)}
                {c.isToday &&
                  hidden.size > 0 &&
                  rest.length === 0 &&
                  (rows.length > 0 || all.length > 0) && <NothingElse />}
                <DoneFold count={over.length}>{over.map(card)}</DoneFold>
              </DayColumn>
            );
          })}
        </div>
      </div>
      <DragOverlay>
        {active && (
          <ActivityCard
            activity={active}
            currency={currency}
            avatarIndex={avatarIndex(active.createdBy.id)}
            lifted
            control={<GripIcon size={16} />}
          />
        )}
      </DragOverlay>
    </DndContext>
  );
}

function DayColumn({
  column,
  ids,
  empty,
  hiddenCount,
  onShowHidden,
  canEdit,
  onAdd,
  check,
  children,
}: {
  column: Column;
  ids: string[];
  empty: boolean;
  hiddenCount: number;
  onShowHidden: () => void;
  canEdit: boolean;
  onAdd: () => void;
  check: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useMessages().itinerary;
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  return (
    <section
      ref={setNodeRef}
      data-column={column.id}
      aria-label={`${column.label}, ${column.sublabel}${column.isToday ? t.todaySuffix : ''}`}
      className={`flex w-[272px] flex-none flex-col gap-2.5 rounded-card p-3 transition-colors ${
        isOver ? 'bg-accent-tint' : 'bg-surface-column'
      } ${column.isToday ? 'outline-2 -outline-offset-2 outline-sign' : ''}`}
    >
      {column.day ? (
        // The date is the column's landmark: a big numeral, like the times on a flight card.
        <div className="flex items-end justify-between gap-2 px-1 pt-1">
          {/* focusable from the ribbon (tabIndex -1: not a tab stop of its own) */}
          <h2 tabIndex={-1} className="flex items-end gap-2.5 rounded-control">
            <span className="sr-only">
              {column.label}, {column.sublabel}
              {column.isToday ? t.todaySuffix : ''}
            </span>
            <span
              aria-hidden="true"
              className={`text-numeral leading-none font-bold tracking-[-0.02em] figures ${column.isToday ? 'text-accent-strong' : ''}`}
            >
              {new Date(column.day.date).getUTCDate()}
            </span>
            <span aria-hidden="true" className="flex flex-col pb-px text-meta leading-tight">
              <span className="font-semibold">{weekdayMonth(new Date(column.day.date))}</span>
              <span className="text-ink-muted">{column.label}</span>
            </span>
          </h2>
          {column.isToday && (
            <span className="mb-0.5 rounded-full bg-signal px-2 py-0.5 text-xs font-bold text-sign">
              {t.today}
            </span>
          )}
        </div>
      ) : (
        <div className="flex min-h-7 items-center justify-between gap-2 px-1 pt-1">
          <h2 tabIndex={-1} className="rounded-control text-body font-bold">
            {column.label}
          </h2>
          <span className="text-meta text-ink-muted">{column.sublabel}</span>
        </div>
      )}
      {column.day && <StayStrip day={column.day} />}
      {column.day && <CarStrip day={column.day} />}
      {check}
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
      <HiddenLine count={hiddenCount} onShow={onShowHidden} />
      {empty && (
        // an empty day points at the group's ideas, where its plans usually come from
        <div className="flex flex-col items-center gap-1 rounded-card border-[1.5px] border-dashed border-border-input px-3 py-4 text-center text-meta text-ink-muted">
          {t.nothingPlanned}
          <Link
            to="../proposals"
            className="flex min-h-11 items-center text-sm font-bold text-accent-strong"
          >
            {t.pickFromIdeas}
          </Link>
        </div>
      )}
      {canEdit && (
        <button
          type="button"
          onClick={onAdd}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-control text-sm font-medium text-ink-secondary hover:bg-surface-muted"
        >
          <PlusIcon size={16} />
          {t.addActivity}
        </button>
      )}
    </section>
  );
}

function SortableCard({
  activity,
  currency,
  avatarIndex,
  disabled,
  issues,
  done,
  onOpen,
  state,
}: {
  activity: ItineraryActivity;
  currency: string;
  avatarIndex: number;
  disabled: boolean;
  issues?: PlanIssue[];
  done: boolean;
  onOpen: () => void;
  state?: LiveState;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: activity.id,
    disabled,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const t = useMessages().itinerary;

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="flex h-16 items-center justify-center rounded-card border-[1.5px] border-dashed border-accent bg-accent-tint text-meta font-semibold text-accent-strong"
      >
        {t.dropHere}
      </div>
    );
  }

  return (
    <ActivityCard
      ref={setNodeRef}
      style={style}
      activity={activity}
      currency={currency}
      avatarIndex={avatarIndex}
      issues={issues}
      done={done}
      onOpen={onOpen}
      state={state}
      control={
        !disabled && (
          <button
            ref={setActivatorNodeRef}
            type="button"
            aria-label={t.dragToMove(activity.title)}
            className="-me-2 flex size-11 cursor-grab touch-none items-center justify-center rounded-control text-ink-muted hover:bg-surface-muted"
            {...attributes}
            {...listeners}
          >
            <GripIcon size={16} />
          </button>
        )
      }
    />
  );
}
