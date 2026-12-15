import { addDaysIso, diffDaysIso } from "@/lib/brazil-holidays";

export type FlowLevel = "light" | "medium" | "heavy";
export type PillPackType = "21+7" | "24+4" | "28" | "custom";
export type PillDayStatus = "taken" | "missed" | "pause";

export interface MenstrualPeriod {
  id: string;
  startDate: string; // YYYY-MM-DD
  endDate: string | null; // null while ongoing
  flow?: FlowLevel;
  symptoms?: string[];
  notes?: string;
}

export interface MenstrualConfig {
  enabled: boolean;
  averageCycleDays: number; // default 28
  averagePeriodDays: number; // default 5
  showFertileWindow: boolean;
  pillTrackingEnabled: boolean;
  pillPackType: PillPackType;
  pillActiveDays: number;
  pillPauseDays: number;
  pillPackStartDate: string | null;
  pillReminderTime: string;
}

export interface DayCycleStatus {
  isLoggedPeriod: boolean;
  isPeriodStart: boolean;
  isPeriodEnd: boolean;
  isPredictedPeriod: boolean;
  isFertileWindow: boolean;
  isOvulationDay: boolean;
  periodId: string | null;
  pillStatus: PillDayStatus | null;
  scheduledPillKind: "active" | "pause" | null;
  pillDayInPack: number | null;
}

export interface PredictedCycleRange {
  startDate: string;
  endDate: string;
  ovulationDate: string;
}

export const SYMPTOM_OPTIONS = [
  "Cólica",
  "Inchaço",
  "Cansaço",
  "Dor de cabeça",
  "Sensível",
  "TPM",
  "Acne",
  "Energia boa",
];

export const DEFAULT_MENSTRUAL_CONFIG: MenstrualConfig = {
  enabled: true,
  averageCycleDays: 28,
  averagePeriodDays: 5,
  showFertileWindow: true,
  pillTrackingEnabled: true,
  pillPackType: "21+7",
  pillActiveDays: 21,
  pillPauseDays: 7,
  pillPackStartDate: null,
  pillReminderTime: "21:00",
};

/**
 * Computes effective average cycle length & period duration from logged periods,
 * falling back to user config defaults when fewer than 2 cycles are logged.
 */
export function computeCycleMetrics(
  periods: MenstrualPeriod[],
  config: MenstrualConfig
): { effectiveCycleDays: number; effectivePeriodDays: number } {
  const sorted = [...periods].sort((a, b) => a.startDate.localeCompare(b.startDate));

  const cycleLengths: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const gap = diffDaysIso(sorted[i - 1].startDate, sorted[i].startDate);
    if (gap >= 18 && gap <= 60) {
      cycleLengths.push(gap);
    }
  }

  const periodDurations: number[] = [];
  for (const p of sorted) {
    if (p.endDate) {
      const dur = diffDaysIso(p.startDate, p.endDate) + 1;
      if (dur >= 1 && dur <= 14) {
        periodDurations.push(dur);
      }
    }
  }

  const effectiveCycleDays =
    cycleLengths.length > 0
      ? Math.round(cycleLengths.reduce((s, v) => s + v, 0) / cycleLengths.length)
      : config.averageCycleDays;

  const effectivePeriodDays =
    periodDurations.length > 0
      ? Math.round(periodDurations.reduce((s, v) => s + v, 0) / periodDurations.length)
      : config.averagePeriodDays;

  return {
    effectiveCycleDays: Math.min(45, Math.max(20, effectiveCycleDays)),
    effectivePeriodDays: Math.min(10, Math.max(2, effectivePeriodDays)),
  };
}

/**
 * Predicts upcoming future menstrual cycles starting from the latest logged period
 * (or from today if none logged yet).
 */
export function getUpcomingPredictedCycles(
  periods: MenstrualPeriod[],
  config: MenstrualConfig,
  fromIso: string,
  count = 6
): PredictedCycleRange[] {
  if (!config.enabled || periods.length === 0) return [];
  const sorted = [...periods].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const latest = sorted[sorted.length - 1];
  const { effectiveCycleDays, effectivePeriodDays } = computeCycleMetrics(periods, config);

  const results: PredictedCycleRange[] = [];
  let cursorStart = addDaysIso(latest.startDate, effectiveCycleDays);
  let safety = 0;

  while (results.length < count && safety < 400) {
    safety++;
    if (cursorStart >= fromIso || addDaysIso(cursorStart, effectivePeriodDays - 1) >= fromIso) {
      const endDate = addDaysIso(cursorStart, effectivePeriodDays - 1);
      const ovulationOffset = Math.max(10, effectiveCycleDays - 14);
      const ovulationDate = addDaysIso(cursorStart, ovulationOffset);
      results.push({ startDate: cursorStart, endDate, ovulationDate });
    }
    cursorStart = addDaysIso(cursorStart, effectiveCycleDays);
  }

  return results;
}

/**
 * Computes O(1) menstrual, fertile, and pill status for any ISO date up to 2050+.
 */
export function evaluateDayCycleStatus(
  isoDate: string,
  periods: MenstrualPeriod[],
  config: MenstrualConfig,
  pillLogs: Record<string, PillDayStatus>
): DayCycleStatus {
  const result: DayCycleStatus = {
    isLoggedPeriod: false,
    isPeriodStart: false,
    isPeriodEnd: false,
    isPredictedPeriod: false,
    isFertileWindow: false,
    isOvulationDay: false,
    periodId: null,
    pillStatus: pillLogs[isoDate] ?? null,
    scheduledPillKind: null,
    pillDayInPack: null,
  };

  if (config.pillTrackingEnabled && config.pillPackStartDate) {
    const totalPackDays = Math.max(1, config.pillActiveDays + config.pillPauseDays);
    const delta = diffDaysIso(config.pillPackStartDate, isoDate);
    if (delta >= 0) {
      const pos = (delta % totalPackDays) + 1;
      result.pillDayInPack = pos;
      result.scheduledPillKind = pos <= config.pillActiveDays ? "active" : "pause";
    }
  }

  if (!config.enabled) return result;

  const { effectiveCycleDays, effectivePeriodDays } = computeCycleMetrics(periods, config);
  const sorted = [...periods].sort((a, b) => a.startDate.localeCompare(b.startDate));

  for (const p of sorted) {
    const effectiveEnd = p.endDate ?? addDaysIso(p.startDate, effectivePeriodDays - 1);
    if (isoDate >= p.startDate && isoDate <= effectiveEnd) {
      result.isLoggedPeriod = true;
      result.periodId = p.id;
      if (isoDate === p.startDate) result.isPeriodStart = true;
      if (p.endDate && isoDate === p.endDate) result.isPeriodEnd = true;
      break;
    }
  }

  if (sorted.length > 0 && !result.isLoggedPeriod) {
    const latest = sorted[sorted.length - 1];
    const latestEnd = latest.endDate ?? addDaysIso(latest.startDate, effectivePeriodDays - 1);
    if (isoDate > latestEnd) {
      const daysSinceLatest = diffDaysIso(latest.startDate, isoDate);
      if (daysSinceLatest >= effectiveCycleDays) {
        const dayInCycle = daysSinceLatest % effectiveCycleDays;
        if (dayInCycle < effectivePeriodDays) {
          result.isPredictedPeriod = true;
        }
        if (config.showFertileWindow) {
          const ovulationDay = Math.max(10, effectiveCycleDays - 14);
          if (dayInCycle === ovulationDay) {
            result.isOvulationDay = true;
            result.isFertileWindow = true;
          } else if (dayInCycle >= ovulationDay - 4 && dayInCycle <= ovulationDay + 1) {
            result.isFertileWindow = true;
          }
        }
      } else if (config.showFertileWindow && daysSinceLatest >= 0) {
        const ovulationDay = Math.max(10, effectiveCycleDays - 14);
        if (daysSinceLatest === ovulationDay) {
          result.isOvulationDay = true;
          result.isFertileWindow = true;
        } else if (daysSinceLatest >= ovulationDay - 4 && daysSinceLatest <= ovulationDay + 1) {
          result.isFertileWindow = true;
        }
      }
    }
  }

  return result;
}
