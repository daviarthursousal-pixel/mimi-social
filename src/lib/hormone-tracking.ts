import { addDaysIso, diffDaysIso } from "@/lib/brazil-holidays";

export type HormoneType = "testosterone" | "estrogen";
export type HormoneMethod = "pill" | "injection" | "gel" | "patch";
export type HormoneLogStatus = "taken" | "skipped";

export interface HormoneConfig {
  enabled: boolean;
  hormoneType: HormoneType;
  method: HormoneMethod;
  medicationLabel: string;
  doseAmount: string;
  intervalDays: number;
  reminderTime: string;
  scheduleStartDate: string | null;
}

export interface HormoneLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  hormoneType: HormoneType;
  method: HormoneMethod;
  dose?: string;
  site?: string;
  status: HormoneLogStatus;
  notes?: string;
}

export const HORMONE_TYPE_META: Record<
  HormoneType,
  { label: string; short: string; cssClass: string }
> = {
  testosterone: {
    label: "Testosterona",
    short: "T",
    cssClass: "hormone-t",
  },
  estrogen: {
    label: "Estrogênio",
    short: "E",
    cssClass: "hormone-e",
  },
};

export const HORMONE_METHOD_META: Record<HormoneMethod, { label: string }> = {
  pill: { label: "Pílula / Comprimido" },
  injection: { label: "Injeção" },
  gel: { label: "Gel" },
  patch: { label: "Adesivo" },
};

export const INJECTION_SITES = [
  "Glúteo direito",
  "Glúteo esquerdo",
  "Coxa direita",
  "Coxa esquerda",
  "Deltóide",
  "Abdômen",
];

export const DEFAULT_HORMONE_CONFIG: HormoneConfig = {
  enabled: true,
  hormoneType: "estrogen",
  method: "pill",
  medicationLabel: "",
  doseAmount: "",
  intervalDays: 1,
  reminderTime: "20:00",
  scheduleStartDate: null,
};

export interface DayHormoneStatus {
  logs: HormoneLogEntry[];
  isScheduledDose: boolean;
}

export function evaluateDayHormoneStatus(
  isoDate: string,
  logs: HormoneLogEntry[],
  config: HormoneConfig
): DayHormoneStatus {
  const dayLogs = logs.filter((entry) => entry.date === isoDate);

  let isScheduledDose = false;
  if (
    config.enabled &&
    config.scheduleStartDate &&
    config.intervalDays >= 1
  ) {
    const delta = diffDaysIso(config.scheduleStartDate, isoDate);
    if (delta >= 0 && delta % config.intervalDays === 0) {
      isScheduledDose = true;
    }
  }

  return {
    logs: dayLogs,
    isScheduledDose,
  };
}

export function getNextScheduledHormoneDate(
  config: HormoneConfig,
  fromIso: string
): string | null {
  if (!config.enabled || !config.scheduleStartDate || config.intervalDays < 1) {
    return null;
  }
  const delta = diffDaysIso(config.scheduleStartDate, fromIso);
  if (delta <= 0) return config.scheduleStartDate;

  const rem = delta % config.intervalDays;
  if (rem === 0) return fromIso;
  return addDaysIso(fromIso, config.intervalDays - rem);
}

export function getUpcomingHormoneDates(
  config: HormoneConfig,
  fromIso: string,
  count = 6
): string[] {
  const first = getNextScheduledHormoneDate(config, fromIso);
  if (!first) return [];
  const dates: string[] = [];
  for (let i = 0; i < count; i++) {
    const nextIso = addDaysIso(first, i * config.intervalDays);
    if (nextIso > "2050-12-31") break;
    dates.push(nextIso);
  }
  return dates;
}
