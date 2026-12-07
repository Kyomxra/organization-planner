import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMemo } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { showMessage, showToast } from '../../auth/utils/feedback';
import { supabase } from '../../../lib/supabase';
import { formatLocalDate } from '../../../lib/date';
import { CalendarEvent, EventDraft, EventTimeRange, NewCalendarEvent } from '../types';
import { EventDetailsModal } from '../components/EventDetailsModal';
import { NewEventModal } from '../components/NewEventModal';
import { OrganizationBottomTabBar } from '../../../navigation/OrganizationBottomTabBar';
import type { OrganizationTab } from '../../../navigation/OrganizationBottomTabBar';

interface CalendarScreenProps {
  organizationId: string;
  organizationName: string;
  role?: 'Executive' | 'Coordinator' | 'Member';
  divisionId?: string | null;
  onSwitchTab: (tab: OrganizationTab) => void;
  onOpenRundown?: (event: CalendarEvent) => void;
  eventDraft?: EventDraft | null;
  editingDraftEvent?: CalendarEvent | null;
  onChooseRundown?: (draft: EventDraft, editingEvent: CalendarEvent | null) => void;
  onRundownChange?: (
    eventId: string,
    rundown: { rundownId: string | null; previousRundownId: string | null },
  ) => Promise<boolean>;
  onDiscardDraft?: () => void;
}

type EventRow = {
  id: string;
  title: string;
  category: string;
  division_id: string | null;
  start_at: string;
  end_at: string;
  description: string;
  notes: string;
};

type EventTimeRow = { id: string; start_at: string; end_at: string };
type DivisionNameRow = { id: string; name: string };
type RundownLinkRow = { id: string; title: string; event_id: string | null };

function formatEventTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }).replace(':', '.');
}

/** Local calendar days an event covers. An end exactly at midnight does not include that next day. */
function coveredLocalDates(startAt: string, endAt: string): string[] {
  const start = new Date(startAt);
  const end = new Date(endAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const lastInstant = new Date(end.getTime() - 1);
  const last = new Date(lastInstant.getFullYear(), lastInstant.getMonth(), lastInstant.getDate());
  const dates: string[] = [];
  while (cursor.getTime() <= last.getTime()) {
    dates.push(formatLocalDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

export function CalendarScreen({
  organizationId,
  organizationName,
  role = 'Member',
  divisionId = null,
  onSwitchTab,
  onOpenRundown,
  eventDraft = null,
  editingDraftEvent = null,
  onChooseRundown,
  onRundownChange,
  onDiscardDraft,
}: CalendarScreenProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const today = new Date();
  const [visibleMonth, setVisibleMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [selectedDay, setSelectedDay] = useState(today.getDate());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(true);
  const requestId = useRef(0);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [isNewEventModalVisible, setIsNewEventModalVisible] = useState(() => eventDraft != null);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(() => (
    eventDraft?.eventId && editingDraftEvent?.id === eventDraft.eventId
      ? editingDraftEvent
      : null
  ));
  const monthYear = visibleMonth.getFullYear();
  const monthIndex = visibleMonth.getMonth();
  const todayDate = formatLocalDate(today);
  const selectedDate = formatLocalDate(new Date(monthYear, monthIndex, selectedDay));
  const isSelectedDatePast = selectedDate < todayDate;
  const monthStart = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
  const daysInMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
  const startDayOffset = (monthStart.getDay() + 6) % 7;

  const loadEvents = useCallback(async () => {
    const request = ++requestId.current;
    const isCurrent = () => request === requestId.current;
    setIsLoadingEvents(true);
    setEvents([]);
    const rangeStart = new Date(monthYear, monthIndex, 1);
    const rangeEnd = new Date(monthYear, monthIndex + 1, 1);
    const { data: eventRows, error } = await supabase
      .from('events')
      .select('id, title, category, division_id, start_at, end_at, description, notes')
      .eq('organization_id', organizationId)
      .lt('start_at', rangeEnd.toISOString())
      .gt('end_at', rangeStart.toISOString())
      .order('start_at');

    if (!isCurrent()) return;
    if (error) {
      showMessage('Could not load events', error.message);
      setIsLoadingEvents(false);
      return;
    }

    const rows = (eventRows ?? []) as EventRow[];
    const divisionIds = [...new Set(rows
      .map((event) => event.division_id)
      .filter((id): id is string => Boolean(id)))];
    const { data: divisionRows, error: divisionError } = divisionIds.length
      ? await supabase
          .from('divisions')
          .select('id, name')
          .eq('organization_id', organizationId)
          .in('id', divisionIds)
      : { data: [], error: null };

    if (!isCurrent()) return;
    if (divisionError) {
      showMessage('Could not load event divisions', divisionError.message);
      setIsLoadingEvents(false);
      return;
    }

    const eventIds = rows.map((event) => event.id);
    const { data: rundownRows, error: rundownError } = eventIds.length
      ? await supabase
          .from('rundowns')
          .select('id, title, event_id')
          .eq('organization_id', organizationId)
          .in('event_id', eventIds)
      : { data: [], error: null };
    if (!isCurrent()) return;
    if (rundownError) {
      showMessage('Could not load event rundowns', rundownError.message);
    }

    const divisionsById = new Map(((divisionRows ?? []) as DivisionNameRow[]).map((division) => [division.id, division.name]));
    const rundownsByEventId = new Map(
      (rundownError ? [] : (rundownRows ?? []) as RundownLinkRow[])
        .filter((rundown) => rundown.event_id)
        .map((rundown) => [rundown.event_id as string, rundown]),
    );
    if (!isCurrent()) return;
    setEvents(rows.map((row) => {
      const start = new Date(row.start_at);
      const end = new Date(row.end_at);
      const rundown = rundownsByEventId.get(row.id);
      const durationMinutes = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
      const duration = durationMinutes >= 60
        ? `${Math.floor(durationMinutes / 60)} hour${durationMinutes >= 120 ? 's' : ''}${durationMinutes % 60 ? ` ${durationMinutes % 60} min` : ''}`
        : `${durationMinutes} min`;

      return {
        id: row.id,
        startAt: row.start_at,
        endAt: row.end_at,
        divisionId: row.division_id,
        title: row.title,
        category: row.category.toUpperCase(),
        orgName: organizationName,
        divisionName: row.division_id ? divisionsById.get(row.division_id) ?? 'Organization' : 'Organization',
        dayOfMonth: start.getDate(),
        month: start.getMonth(),
        year: start.getFullYear(),
        dateLabel: start.toLocaleDateString(undefined, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }),
        startTime: formatEventTime(start),
        endTime: formatEventTime(end),
        duration,
        description: row.description,
        notes: row.notes,
        linkedRundown: rundown ? {
          id: rundown.id,
          title: rundown.title,
        } : undefined,
      };
    }));
    setIsLoadingEvents(false);
  }, [monthIndex, monthYear, organizationId, organizationName]);

  useEffect(() => {
    void loadEvents();
    return () => {
      requestId.current += 1;
    };
  }, [loadEvents]);

  const eventDays = new Set<number>();
  for (const event of events) {
    for (const date of coveredLocalDates(event.startAt, event.endAt)) {
      const [year, month, day] = date.split('-').map(Number);
      if (year === monthYear && month === monthIndex + 1) eventDays.add(day);
    }
  }
  const daysOfWeek = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const dayEvents = events.filter((event) => coveredLocalDates(event.startAt, event.endAt).includes(selectedDate));

  const loadEventTimes = async (startDate: string, endDate: string) => {
    const rangeStart = new Date(`${startDate}T00:00:00`);
    const rangeEnd = new Date(`${endDate}T00:00:00`);
    rangeEnd.setDate(rangeEnd.getDate() + 1);
    const { data, error } = await supabase
      .from('events')
      .select('id, start_at, end_at')
      .eq('organization_id', organizationId)
      .lt('start_at', rangeEnd.toISOString())
      .gt('end_at', rangeStart.toISOString());

    if (error) return { events: [] as EventTimeRange[], error: error.message };
    const rows = (data ?? []) as EventTimeRow[];
    return {
      events: rows.map((row) => ({
        id: row.id,
        startAt: row.start_at,
        endAt: row.end_at,
      })),
      error: null,
    };
  };

  const handleSaveEvent = async (
    event: NewCalendarEvent,
    rundown: { id: string | null; previousId: string | null },
  ): Promise<boolean> => {
    if (!editingEvent && formatLocalDate(new Date(event.startAt)) < formatLocalDate(new Date())) {
      showMessage('Past dates unavailable', 'Events must be scheduled for today or a future date.');
      return false;
    }

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      showToast('error', 'Could not save event', userError?.message ?? 'Sign in again and retry.');
      return false;
    }

    if (role === 'Coordinator' && !divisionId) {
      showMessage('No division assigned', 'Ask an executive to assign you to a division before managing events.');
      return false;
    }

    const scheduleChanged = !editingEvent
      || new Date(editingEvent.startAt).getTime() !== new Date(event.startAt).getTime()
      || new Date(editingEvent.endAt).getTime() !== new Date(event.endAt).getTime();
    if (scheduleChanged) {
      const overlapQuery = supabase
        .from('events')
        .select('id, title')
        .eq('organization_id', organizationId)
        .lt('start_at', event.endAt)
        .gt('end_at', event.startAt);
      const scopedOverlapQuery = editingEvent
        ? overlapQuery.neq('id', editingEvent.id)
        : overlapQuery;
      const { data: overlappingEvent, error: overlapError } = await scopedOverlapQuery
        .limit(1)
        .maybeSingle();

      if (overlapError) {
        showToast('error', 'Could not check event time', overlapError.message);
        return false;
      }
      if (overlappingEvent) {
        showMessage(
          'Time conflict',
          `This event overlaps with "${overlappingEvent.title}". Choose a different time.`,
        );
        return false;
      }
    }

    const eventData = {
      title: event.title,
      category: event.category.toLowerCase(),
      description: event.description,
      notes: event.notes,
      start_at: event.startAt,
      end_at: event.endAt,
      division_id: role === 'Coordinator' ? divisionId : editingEvent?.divisionId ?? null,
    };
    const result = editingEvent
      ? await supabase
          .from('events')
          .update(eventData)
          .eq('organization_id', organizationId)
          .eq('id', editingEvent.id)
          .select('id')
          .maybeSingle()
      : await supabase
          .from('events')
          .insert({ ...eventData, organization_id: organizationId, created_by: user.id })
          .select('id')
          .maybeSingle();

    if (result.error || !result.data) {
      if (result.error?.code === '23P01') {
        showMessage('Time conflict', 'Another event already overlaps with this time. Choose a different time.');
        return false;
      }
      showToast('error', 'Could not save event', result.error?.message ?? 'You may not have permission to change this event.');
      return false;
    }

    const rundownChanged = rundown.id !== rundown.previousId;
    const rundownUpdated = !rundownChanged || !onRundownChange
      ? true
      : await onRundownChange(result.data.id, {
        rundownId: rundown.id,
        previousRundownId: rundown.previousId,
      });
    await loadEvents();
    if (!rundownUpdated) {
      showToast('error', 'Event saved', 'The event was saved and the rundown was not updated.');
      return true;
    }
    showToast('success', editingEvent ? 'Event updated' : 'Event created', 'Your event has been saved.');
    return true;
  };

  const deleteSelectedEvent = async () => {
    if (!selectedEvent) return;
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      showToast('error', 'Could not delete event', userError?.message ?? 'Sign in again and retry.');
      return;
    }
    const { data, error } = await supabase
      .from('events')
      .delete()
      .eq('organization_id', organizationId)
      .eq('id', selectedEvent.id)
      .select('id')
      .maybeSingle();
    if (error || !data) {
      showToast('error', 'Could not delete event', error?.message ?? 'You may not have permission to delete this event.');
      return;
    }
    setSelectedEvent(null);
    await loadEvents();
    showToast('success', 'Event deleted', 'The event was deleted successfully.');
  };

  useEffect(() => {
    if (!eventDraft) return;
    setEditingEvent(
      eventDraft.eventId && editingDraftEvent?.id === eventDraft.eventId
        ? editingDraftEvent
        : null,
    );
    setIsNewEventModalVisible(true);
  }, [editingDraftEvent, eventDraft]);

  return (
    <View style={styles.root}>
      {/* Top Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>
            {visibleMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </Text>
          <Text style={styles.headerSubtitle}>
            {events.length} event{events.length === 1 ? '' : 's'} this month
          </Text>
        </View>
        <View style={styles.monthNav}>
          <TouchableOpacity
            style={styles.navCircle}
            hitSlop={8}
            onPress={() => {
              const previous = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1);
              setVisibleMonth(previous);
              setSelectedDay(1);
            }}
          >
            <Svg width={14} height={14} viewBox="0 0 20 20">
              <Path d="M12 4L6 10L12 16" fill="none" stroke={colors.text} strokeWidth={2} strokeLinecap="round" />
            </Svg>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.navCircle}
            hitSlop={8}
            onPress={() => {
              const next = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
              setVisibleMonth(next);
              setSelectedDay(1);
            }}
          >
            <Svg width={14} height={14} viewBox="0 0 20 20">
              <Path d="M8 4L14 10L8 16" fill="none" stroke={colors.text} strokeWidth={2} strokeLinecap="round" />
            </Svg>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Calendar Card */}
        <View style={styles.calendarCard}>
          {/* Days of week header */}
          <View style={styles.weekHeader}>
            {daysOfWeek.map((day, idx) => (
              <Text key={day} style={[styles.weekDayText, idx === 6 && styles.sundayText]}>
                {day}
              </Text>
            ))}
          </View>

          {/* Dates Grid */}
          <View style={styles.datesGrid}>
            {/* Empty slots before day 1 */}
            {Array.from({ length: startDayOffset }).map((_, i) => (
              <View key={`empty-${i}`} style={styles.dateSlot} />
            ))}

            {/* Days 1 to 31 */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const isSelected = selectedDay === dayNum;
              const hasEvent = eventDays.has(dayNum);
              const isPastDate = formatLocalDate(new Date(monthYear, monthIndex, dayNum)) < todayDate;
              const canViewDate = !isPastDate || hasEvent;

              return (
                <TouchableOpacity
                  key={`day-${dayNum}`}
                  style={[styles.dateSlot, isPastDate && styles.dateSlotPast]}
                  disabled={!canViewDate}
                  onPress={() => setSelectedDay(dayNum)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected, disabled: !canViewDate }}
                >
                  <View style={[styles.dayCircle, isSelected && styles.dayCircleSelected]}>
                    <Text style={[
                      styles.dayText,
                      isPastDate && styles.dayTextPast,
                      isSelected && styles.dayTextSelected,
                    ]}>
                      {dayNum}
                    </Text>
                  </View>
                  {hasEvent && <View style={styles.eventDot} />}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Legend */}
          <View style={styles.legendRow}>
            <View style={styles.legendDot} />
            <Text style={styles.legendText}>Organization meeting</Text>
          </View>
        </View>

        {/* Selected Date Section */}
        <View style={styles.dateEventsHeader}>
          <Text style={styles.selectedDateTitle}>
            {new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), selectedDay)
              .toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}
          </Text>
          {dayEvents.length > 0 && (
            <View style={styles.eventCountBadge}>
              <Text style={styles.eventCountBadgeText}>
                {dayEvents.length} EVENT{dayEvents.length > 1 ? 'S' : ''}
              </Text>
            </View>
          )}
        </View>

        {/* Events List or Empty State */}
        {isLoadingEvents ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>Loading events</Text>
          </View>
        ) : dayEvents.length > 0 ? (
          dayEvents.map((ev) => (
            <TouchableOpacity
              key={ev.id}
              style={styles.eventCard}
              onPress={() => setSelectedEvent(ev)}
              activeOpacity={0.88}
            >
              {/* Time Column */}
              <View style={styles.timeCol}>
                <Text style={styles.timeStart}>{ev.startTime}</Text>
                <Text style={styles.timeEnd}>{ev.endTime}</Text>
              </View>

              {/* Vertical Orange Accent Bar */}
              <View style={styles.accentBar} />

              {/* Event Info */}
              <View style={styles.eventInfoCol}>
                <Text style={styles.eventTitleText} numberOfLines={1}>
                  {ev.title}
                </Text>
                <View style={styles.divisionMeta}>
                  <Svg width={12} height={12} viewBox="0 0 20 20" style={styles.metaIcon}>
                    <Circle cx="8" cy="6" r="3" fill="none" stroke={colors.muted} strokeWidth={1.6} />
                    <Path d="M3 16 C3 13, 5 11, 8 11 C11 11, 13 13, 13 16" fill="none" stroke={colors.muted} strokeWidth={1.6} />
                    <Circle cx="15" cy="7" r="2.2" fill="none" stroke={colors.muted} strokeWidth={1.4} />
                    <Path d="M14 12 C15.5 12.5, 17 13.5, 17 15" fill="none" stroke={colors.muted} strokeWidth={1.4} />
                  </Svg>
                  <Text style={styles.divisionMetaText}>
                    {ev.divisionId ? `Division · ${ev.divisionName}` : 'Organization-wide'}
                  </Text>
                </View>
              </View>

              {/* Right Chevron */}
              <Svg width={14} height={14} viewBox="0 0 20 20">
                <Path d="M7 4L13 10L7 16" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" />
              </Svg>
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No Events yet</Text>
          </View>
        )}

        {/* Add Event Button */}
        {role === 'Executive' || (role === 'Coordinator' && divisionId) ? (
          <>
            <TouchableOpacity
              style={[styles.addEventBtn, isSelectedDatePast && styles.addEventBtnDisabled]}
              disabled={isSelectedDatePast}
              onPress={() => {
                setEditingEvent(null);
                setIsNewEventModalVisible(true);
              }}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityState={{ disabled: isSelectedDatePast }}
            >
              <Text style={styles.addEventBtnText}>+ Add Event</Text>
            </TouchableOpacity>
            {isSelectedDatePast && (
              <Text style={styles.pastDateHint}>Past dates cannot be used to add events.</Text>
            )}
          </>
        ) : role === 'Coordinator' ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>A division assignment is required to manage events.</Text>
          </View>
        ) : null}
      </ScrollView>

      {/* Bottom Tab Bar */}
      <OrganizationBottomTabBar activeTab="calendar" onSelect={onSwitchTab} />

      {/* Modals */}
      <EventDetailsModal
        visible={!!selectedEvent}
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        canManageEvent={role === 'Executive' || (
          role === 'Coordinator'
          && !!divisionId
          && selectedEvent?.divisionId === divisionId
        )}
        onEdit={() => {
          if (!selectedEvent) return;
          setEditingEvent(selectedEvent);
          setSelectedEvent(null);
          setIsNewEventModalVisible(true);
        }}
        onDelete={() => { void deleteSelectedEvent(); }}
        onOpenRundown={selectedEvent?.linkedRundown && onOpenRundown ? () => {
          if (!selectedEvent) return;
          onOpenRundown(selectedEvent);
          setSelectedEvent(null);
        } : undefined}
      />

      <NewEventModal
        visible={isNewEventModalVisible}
        initialEvent={editingEvent}
        fixedDivisionId={role === 'Coordinator' ? divisionId : null}
        initialDate={formatLocalDate(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), selectedDay))}
        draft={eventDraft}
        canAttachRundown={role === 'Executive'}
        onChooseRundown={onChooseRundown
          ? (draft) => onChooseRundown(draft, editingEvent)
          : undefined}
        onLoadEventTimes={loadEventTimes}
        onClose={() => {
          setIsNewEventModalVisible(false);
          setEditingEvent(null);
          onDiscardDraft?.();
        }}
        onSave={handleSaveEvent}
      />
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 14,
    backgroundColor: colors.background,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.muted,
    marginTop: 2,
  },
  monthNav: {
    flexDirection: 'row',
    gap: 8,
  },
  navCircle: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 32,
  },
  calendarCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 22,
  },
  weekHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  weekDayText: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
  },
  sundayText: {
    color: colors.error500,
  },
  datesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dateSlot: {
    width: '14.28%',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  dateSlotPast: {
    opacity: 0.65,
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleSelected: {
    backgroundColor: colors.primary,
  },
  dayText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  dayTextSelected: {
    color: colors.surface,
    fontWeight: '700',
  },
  dayTextPast: {
    color: colors.muted,
  },
  eventDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.secondary,
    marginTop: 2,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.background,
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.secondary,
    marginRight: 6,
  },
  legendText: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: '600',
  },
  dateEventsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  selectedDateTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },
  eventCountBadge: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  eventCountBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 0.4,
  },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  timeCol: {
    width: 48,
    marginRight: 10,
  },
  timeStart: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  timeEnd: {
    fontSize: 11,
    color: colors.muted,
    marginTop: 2,
  },
  accentBar: {
    width: 3.5,
    height: 38,
    borderRadius: 2,
    backgroundColor: colors.primary,
    marginRight: 12,
  },
  eventInfoCol: {
    flex: 1,
  },
  eventTitleText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 4,
  },
  divisionMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaIcon: {
    marginRight: 5,
  },
  divisionMetaText: {
    fontSize: 12,
    color: colors.muted,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 13,
    color: colors.muted,
    fontWeight: '600',
  },
  addEventBtn: {
    height: 50,
    backgroundColor: colors.primary,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    shadowColor: colors.primary,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  addEventBtnDisabled: {
    opacity: 0.45,
  },
  addEventBtnText: {
    color: colors.surface,
    fontSize: 14,
    fontWeight: '700',
  },
  pastDateHint: {
    color: colors.muted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
});
