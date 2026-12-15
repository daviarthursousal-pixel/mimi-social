export type HolidayKind = "national" | "commemorative";

export interface CalendarHoliday {
  date: string; // YYYY-MM-DD
  name: string;
  kind: HolidayKind;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatIsoDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function parseIsoDate(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split("-").map(Number);
  return { year: y || 2026, month: m || 1, day: d || 1 };
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const { year, month, day } = parseIsoDate(iso);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  const t1 = Date.UTC(a.year, a.month - 1, a.day);
  const t2 = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((t2 - t1) / 86_400_000);
}

/**
 * Anonymous Gregorian Easter Computus algorithm (valid for 1583–4099).
 */
export function getEasterSundayIso(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return formatIsoDate(year, month, day);
}

function getNthWeekdayOfMonth(
  year: number,
  month: number,
  weekday: number, // 0 = Sunday
  nth: number
): string {
  const firstDay = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const offset = (weekday - firstDay + 7) % 7;
  const day = 1 + offset + (nth - 1) * 7;
  return formatIsoDate(year, month, day);
}

const yearHolidaysCache = new Map<number, CalendarHoliday[]>();

/**
 * Computes all Brazilian national holidays and major commemorative dates
 * for any year (tested through 2050+).
 */
export function getBrazilHolidaysForYear(year: number): CalendarHoliday[] {
  const cached = yearHolidaysCache.get(year);
  if (cached) return cached;

  const easter = getEasterSundayIso(year);

  const items: CalendarHoliday[] = [
    { date: formatIsoDate(year, 1, 1), name: "Confraternização Universal (Ano Novo)", kind: "national" },
    { date: addDaysIso(easter, -48), name: "Segunda de Carnaval", kind: "commemorative" },
    { date: addDaysIso(easter, -47), name: "Carnaval", kind: "national" },
    { date: addDaysIso(easter, -46), name: "Quarta-feira de Cinzas", kind: "commemorative" },
    { date: formatIsoDate(year, 3, 8), name: "Dia Internacional da Mulher", kind: "commemorative" },
    { date: addDaysIso(easter, -2), name: "Sexta-feira Santa", kind: "national" },
    { date: easter, name: "Páscoa", kind: "national" },
    { date: formatIsoDate(year, 4, 21), name: "Tiradentes", kind: "national" },
    { date: formatIsoDate(year, 5, 1), name: "Dia do Trabalhador", kind: "national" },
    { date: getNthWeekdayOfMonth(year, 5, 0, 2), name: "Dia das Mães", kind: "commemorative" },
    { date: addDaysIso(easter, 60), name: "Corpus Christi", kind: "national" },
    { date: formatIsoDate(year, 6, 12), name: "Dia dos Namorados", kind: "commemorative" },
    { date: getNthWeekdayOfMonth(year, 8, 0, 2), name: "Dia dos Pais", kind: "commemorative" },
    { date: formatIsoDate(year, 9, 7), name: "Independência do Brasil", kind: "national" },
    { date: formatIsoDate(year, 10, 12), name: "Nossa Senhora Aparecida", kind: "national" },
    { date: formatIsoDate(year, 11, 2), name: "Finados", kind: "national" },
    { date: formatIsoDate(year, 11, 15), name: "Proclamação da República", kind: "national" },
    { date: formatIsoDate(year, 11, 20), name: "Dia da Consciência Negra", kind: "national" },
    { date: formatIsoDate(year, 12, 24), name: "Véspera de Natal", kind: "commemorative" },
    { date: formatIsoDate(year, 12, 25), name: "Natal", kind: "national" },
    { date: formatIsoDate(year, 12, 31), name: "Véspera de Ano Novo", kind: "commemorative" },
  ];

  items.sort((a, b) => a.date.localeCompare(b.date));
  yearHolidaysCache.set(year, items);
  return items;
}
