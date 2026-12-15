import {
  DEFAULT_MENSTRUAL_CONFIG,
  type MenstrualConfig,
  type MenstrualPeriod,
  type PillDayStatus,
} from "@/lib/menstrual-cycle";
import {
  DEFAULT_HORMONE_CONFIG,
  type HormoneConfig,
  type HormoneLogEntry,
} from "@/lib/hormone-tracking";

export type CalendarEventCategory =
  | "birthday"
  | "appointment"
  | "reminder"
  | "special";

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string;
  category: CalendarEventCategory;
  repeatYearly: boolean;
  notes?: string;
}

export interface UserCalendarData {
  events: CalendarEvent[];
  periods: MenstrualPeriod[];
  menstrualConfig: MenstrualConfig;
  pillLogs: Record<string, PillDayStatus>;
  hormoneConfig: HormoneConfig;
  hormoneLogs: HormoneLogEntry[];
}

export const EVENT_CATEGORY_META: Record<
  CalendarEventCategory,
  { label: string; badgeClass: string }
> = {
  birthday: { label: "Aniversário", badgeClass: "cat-birthday" },
  appointment: { label: "Data marcada", badgeClass: "cat-appointment" },
  reminder: { label: "Lembrete", badgeClass: "cat-reminder" },
  special: { label: "Especial", badgeClass: "cat-special" },
};

export function createDefaultCalendarData(): UserCalendarData {
  return {
    events: [],
    periods: [],
    menstrualConfig: { ...DEFAULT_MENSTRUAL_CONFIG },
    pillLogs: {},
    hormoneConfig: { ...DEFAULT_HORMONE_CONFIG },
    hormoneLogs: [],
  };
}

function storageKey(userId: string | null | undefined): string {
  return `mimi_calendar_v1_${userId || "guest"}`;
}

export function loadUserCalendarData(
  userId: string | null | undefined
): UserCalendarData {
  if (typeof window === "undefined") return createDefaultCalendarData();
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return createDefaultCalendarData();
    const parsed = JSON.parse(raw) as Partial<UserCalendarData>;
    return {
      events: Array.isArray(parsed.events) ? parsed.events : [],
      periods: Array.isArray(parsed.periods) ? parsed.periods : [],
      menstrualConfig: {
        ...DEFAULT_MENSTRUAL_CONFIG,
        ...(parsed.menstrualConfig ?? {}),
      },
      pillLogs:
        parsed.pillLogs && typeof parsed.pillLogs === "object"
          ? parsed.pillLogs
          : {},
      hormoneConfig: {
        ...DEFAULT_HORMONE_CONFIG,
        ...(parsed.hormoneConfig ?? {}),
      },
      hormoneLogs: Array.isArray(parsed.hormoneLogs)
        ? parsed.hormoneLogs
        : [],
    };
  } catch {
    return createDefaultCalendarData();
  }
}

export function saveUserCalendarData(
  userId: string | null | undefined,
  data: UserCalendarData
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Checks whether an event matches a given ISO date (exact date or yearly recurrence
 * from the event's start year through 2050+).
 */
export function eventMatchesDate(event: CalendarEvent, isoDate: string): boolean {
  if (event.date === isoDate) return true;
  if (!event.repeatYearly) return false;

  const [ey, em, ed] = event.date.split("-").map(Number);
  const [ty, tm, td] = isoDate.split("-").map(Number);
  if (ty < ey) return false;
  if (em === 2 && ed === 29) {
    const isLeap = (ty % 4 === 0 && ty % 100 !== 0) || ty % 400 === 0;
    return tm === 2 && td === (isLeap ? 29 : 28);
  }
  return em === tm && ed === td;
}
