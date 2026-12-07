export interface CalendarEvent {
  id: string;
  startAt: string;
  endAt: string;
  divisionId: string | null;
  title: string;
  category: string; // e.g. "ORGANIZATION MEETING"
  orgName: string;
  divisionName: string;
  dayOfMonth: number; // 5
  month: number; // 9 for Oct (0-indexed or 10)
  year: number; // 2026
  dateLabel: string; // "Monday, 5 October 2026"
  startTime: string; // "21.00"
  endTime: string; // "22.00"
  duration: string; // "1 hour"
  description: string;
  linkedRundown?: {
    id: string;
    title: string;
  };
  notes?: string;
}

export interface NewCalendarEvent {
  title: string;
  category: string;
  description: string;
  notes: string;
  startAt: string;
  endAt: string;
}

export interface EventTimeRange {
  id: string;
  startAt: string;
  endAt: string;
}

export interface EventDraft {
  title: string;
  description: string;
  notes: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  rundownId: string | null;
  rundownTitle: string | null;
  eventId: string | null;
}
