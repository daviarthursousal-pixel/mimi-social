"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useMimi } from "@/components/MimiContext";
import {
  CalendarIcon,
  DropletIcon,
  FlowerIcon,
  PillIcon,
  PlusIcon,
  SparkleIcon,
  SyringeIcon,
} from "@/components/MimiIcons";
import {
  addDaysIso,
  diffDaysIso,
  formatIsoDate,
  getBrazilHolidaysForYear,
  pad2,
  parseIsoDate,
  type CalendarHoliday,
} from "@/lib/brazil-holidays";
import {
  computeCycleMetrics,
  evaluateDayCycleStatus,
  getUpcomingPredictedCycles,
  SYMPTOM_OPTIONS,
  type FlowLevel,
  type MenstrualPeriod,
  type PillDayStatus,
  type PillPackType,
} from "@/lib/menstrual-cycle";
import {
  evaluateDayHormoneStatus,
  getNextScheduledHormoneDate,
  getUpcomingHormoneDates,
  HORMONE_METHOD_META,
  HORMONE_TYPE_META,
  INJECTION_SITES,
  type HormoneLogEntry,
  type HormoneLogStatus,
  type HormoneMethod,
  type HormoneType,
} from "@/lib/hormone-tracking";
import {
  createDefaultCalendarData,
  EVENT_CATEGORY_META,
  eventMatchesDate,
  loadUserCalendarData,
  saveUserCalendarData,
  type CalendarEvent,
  type CalendarEventCategory,
  type UserCalendarData,
} from "@/lib/calendar-storage";

const MIN_YEAR = 2000;
const MAX_YEAR = 2050;

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function getLocalTodayIso(): string {
  const now = new Date();
  return formatIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function formatBrDate(iso: string): string {
  const { year, month, day } = parseIsoDate(iso);
  return `${pad2(day)}/${pad2(month)}/${year}`;
}

function formatLongDate(iso: string): string {
  const { year, month, day } = parseIsoDate(iso);
  const dt = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(dt);
}

type WorkbenchTab = "events" | "menstrual" | "hormones" | "holidays";

export function CalendarView() {
  const { profile, showToast } = useMimi();
  const userId = profile?.id ?? null;

  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const todayParts = useMemo(() => parseIsoDate(todayIso), [todayIso]);

  const [data, setData] = useState<UserCalendarData>(() =>
    createDefaultCalendarData()
  );
  const [hydrated, setHydrated] = useState(false);

  const [viewYear, setViewYear] = useState<number>(() =>
    Math.min(MAX_YEAR, Math.max(MIN_YEAR, todayParts.year))
  );
  const [viewMonth, setViewMonth] = useState<number>(todayParts.month);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("events");

  // Layer visibility toggles
  const [showHolidays, setShowHolidays] = useState(true);
  const [showUserEvents, setShowUserEvents] = useState(true);

  // Add-event form state
  const [eventTitle, setEventTitle] = useState("");
  const [eventCategory, setEventCategory] =
    useState<CalendarEventCategory>("birthday");
  const [eventTime, setEventTime] = useState("");
  const [eventRepeatYearly, setEventRepeatYearly] = useState(true);
  const [eventNotes, setEventNotes] = useState("");

  // Past-period quick backfill form
  const [backfillStart, setBackfillStart] = useState("");
  const [backfillEnd, setBackfillEnd] = useState("");
  const [backfillFlow, setBackfillFlow] = useState<FlowLevel>("medium");

  // Hormone (Testosterone / Estrogen) quick log form state
  const [logHormoneType, setLogHormoneType] =
    useState<HormoneType>("estrogen");
  const [logHormoneMethod, setLogHormoneMethod] =
    useState<HormoneMethod>("pill");
  const [logHormoneDose, setLogHormoneDose] = useState("");
  const [logHormoneSite, setLogHormoneSite] = useState(INJECTION_SITES[0]);
  const [logHormoneNotes, setLogHormoneNotes] = useState("");

  useEffect(() => {
    const loaded = loadUserCalendarData(userId);
    setData(loaded);
    setLogHormoneType(loaded.hormoneConfig.hormoneType);
    setLogHormoneMethod(loaded.hormoneConfig.method);
    setLogHormoneDose(loaded.hormoneConfig.doseAmount);
    setHydrated(true);
  }, [userId]);

  function updateCalendarData(
    updater: (prev: UserCalendarData) => UserCalendarData
  ) {
    setData((prev) => {
      const next = updater(prev);
      saveUserCalendarData(userId, next);
      return next;
    });
  }

  const yearHolidays = useMemo(
    () => getBrazilHolidaysForYear(viewYear),
    [viewYear]
  );

  const holidaysByDate = useMemo(() => {
    const map = new Map<string, CalendarHoliday[]>();
    for (const h of yearHolidays) {
      const list = map.get(h.date) ?? [];
      list.push(h);
      map.set(h.date, list);
    }
    return map;
  }, [yearHolidays]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth - 1, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
    const cells: Array<{ iso: string; day: number } | null> = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        iso: formatIsoDate(viewYear, viewMonth, d),
        day: d,
      });
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  const selectedHolidays = useMemo(() => {
    const { year } = parseIsoDate(selectedDate);
    return getBrazilHolidaysForYear(year).filter((h) => h.date === selectedDate);
  }, [selectedDate]);

  const selectedEvents = useMemo(
    () =>
      data.events.filter((ev) => eventMatchesDate(ev, selectedDate)),
    [data.events, selectedDate]
  );

  const selectedCycle = useMemo(
    () =>
      evaluateDayCycleStatus(
        selectedDate,
        data.periods,
        data.menstrualConfig,
        data.pillLogs
      ),
    [selectedDate, data.periods, data.menstrualConfig, data.pillLogs]
  );

  const selectedPeriodRecord = useMemo(
    () =>
      selectedCycle.periodId
        ? data.periods.find((p) => p.id === selectedCycle.periodId) ?? null
        : null,
    [selectedCycle.periodId, data.periods]
  );

  const cycleMetrics = useMemo(
    () => computeCycleMetrics(data.periods, data.menstrualConfig),
    [data.periods, data.menstrualConfig]
  );

  const upcomingPredicted = useMemo(
    () =>
      getUpcomingPredictedCycles(
        data.periods,
        data.menstrualConfig,
        todayIso,
        5
      ),
    [data.periods, data.menstrualConfig, todayIso]
  );

  const todayCycleStatus = useMemo(
    () =>
      evaluateDayCycleStatus(
        todayIso,
        data.periods,
        data.menstrualConfig,
        data.pillLogs
      ),
    [todayIso, data.periods, data.menstrualConfig, data.pillLogs]
  );

  const selectedHormoneStatus = useMemo(
    () =>
      evaluateDayHormoneStatus(
        selectedDate,
        data.hormoneLogs,
        data.hormoneConfig
      ),
    [selectedDate, data.hormoneLogs, data.hormoneConfig]
  );

  const nextHormoneDate = useMemo(
    () => getNextScheduledHormoneDate(data.hormoneConfig, todayIso),
    [data.hormoneConfig, todayIso]
  );

  const upcomingHormoneDates = useMemo(
    () => getUpcomingHormoneDates(data.hormoneConfig, todayIso, 6),
    [data.hormoneConfig, todayIso]
  );

  const lastInjectionSite = useMemo(() => {
    const sorted = [...data.hormoneLogs]
      .filter((l) => l.method === "injection" && l.site && l.status === "taken")
      .sort((a, b) => b.date.localeCompare(a.date));
    return sorted[0]?.site ?? null;
  }, [data.hormoneLogs]);

  const nextHolidayFromToday = useMemo(() => {
    const list = [
      ...getBrazilHolidaysForYear(todayParts.year),
      ...(todayParts.year < MAX_YEAR
        ? getBrazilHolidaysForYear(todayParts.year + 1)
        : []),
    ];
    return (
      list.find((h) => h.date >= todayIso && h.kind === "national") ?? null
    );
  }, [todayIso, todayParts.year]);

  function navigateToMonth(year: number, month: number) {
    let y = year;
    let m = month;
    if (m < 1) {
      y -= 1;
      m = 12;
    } else if (m > 12) {
      y += 1;
      m = 1;
    }
    if (y < MIN_YEAR) {
      y = MIN_YEAR;
      m = 1;
    }
    if (y > MAX_YEAR) {
      y = MAX_YEAR;
      m = 12;
    }
    setViewYear(y);
    setViewMonth(m);
  }

  function jumpToDate(iso: string) {
    const { year, month } = parseIsoDate(iso);
    const clampedY = Math.min(MAX_YEAR, Math.max(MIN_YEAR, year));
    setViewYear(clampedY);
    setViewMonth(month);
    setSelectedDate(iso);
  }

  function handleAddEvent(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = eventTitle.trim();
    if (!cleanTitle) {
      showToast("Digite um nome para o evento.");
      return;
    }
    const newEvent: CalendarEvent = {
      id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      date: selectedDate,
      time: eventTime.trim() || undefined,
      category: eventCategory,
      repeatYearly: eventRepeatYearly,
      notes: eventNotes.trim() || undefined,
    };
    updateCalendarData((prev) => ({
      ...prev,
      events: [...prev.events, newEvent],
    }));
    setEventTitle("");
    setEventTime("");
    setEventNotes("");
    showToast("Evento adicionado ao seu calendário!");
  }

  function handleDeleteEvent(id: string) {
    updateCalendarData((prev) => ({
      ...prev,
      events: prev.events.filter((ev) => ev.id !== id),
    }));
    showToast("Evento removido.");
  }

  function handleMarkPeriodStart(dateIso: string) {
    updateCalendarData((prev) => {
      const existing = prev.periods.find((p) => {
        const effEnd =
          p.endDate ??
          addDaysIso(p.startDate, prev.menstrualConfig.averagePeriodDays - 1);
        return dateIso >= p.startDate && dateIso <= effEnd;
      });
      if (existing) {
        return {
          ...prev,
          menstrualConfig: { ...prev.menstrualConfig, enabled: true },
          periods: prev.periods.map((p) =>
            p.id === existing.id ? { ...p, startDate: dateIso } : p
          ),
        };
      }
      const nextPeriod: MenstrualPeriod = {
        id: `per-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        startDate: dateIso,
        endDate: null,
        flow: "medium",
        symptoms: [],
      };
      return {
        ...prev,
        menstrualConfig: { ...prev.menstrualConfig, enabled: true },
        periods: [...prev.periods, nextPeriod].sort((a, b) =>
          a.startDate.localeCompare(b.startDate)
        ),
      };
    });
    showToast(`Início da menstruação marcado em ${formatBrDate(dateIso)}`);
  }

  function handleMarkPeriodEnd(dateIso: string) {
    updateCalendarData((prev) => {
      const sorted = [...prev.periods].sort((a, b) =>
        b.startDate.localeCompare(a.startDate)
      );
      const target = sorted.find((p) => {
        const gap = diffDaysIso(p.startDate, dateIso);
        return gap >= 0 && gap <= 14;
      });

      if (target) {
        return {
          ...prev,
          menstrualConfig: { ...prev.menstrualConfig, enabled: true },
          periods: prev.periods.map((p) =>
            p.id === target.id ? { ...p, endDate: dateIso } : p
          ),
        };
      }

      const estStart = addDaysIso(
        dateIso,
        -(prev.menstrualConfig.averagePeriodDays - 1)
      );
      const created: MenstrualPeriod = {
        id: `per-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        startDate: estStart,
        endDate: dateIso,
        flow: "medium",
        symptoms: [],
      };
      return {
        ...prev,
        menstrualConfig: { ...prev.menstrualConfig, enabled: true },
        periods: [...prev.periods, created].sort((a, b) =>
          a.startDate.localeCompare(b.startDate)
        ),
      };
    });
    showToast(`Fim da menstruação marcado em ${formatBrDate(dateIso)}`);
  }

  function handleAddBackfillPeriod(e: React.FormEvent) {
    e.preventDefault();
    if (!backfillStart) {
      showToast("Informe a data de início do período.");
      return;
    }
    const end = backfillEnd || null;
    if (end && end < backfillStart) {
      showToast("A data de término precisa ser igual ou após o início.");
      return;
    }
    const item: MenstrualPeriod = {
      id: `per-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      startDate: backfillStart,
      endDate: end,
      flow: backfillFlow,
      symptoms: [],
    };
    updateCalendarData((prev) => ({
      ...prev,
      menstrualConfig: { ...prev.menstrualConfig, enabled: true },
      periods: [...prev.periods, item].sort((a, b) =>
        a.startDate.localeCompare(b.startDate)
      ),
    }));
    setBackfillStart("");
    setBackfillEnd("");
    showToast("Período salvo no histórico!");
  }

  function handleUpdatePeriod(
    periodId: string,
    patch: Partial<MenstrualPeriod>
  ) {
    updateCalendarData((prev) => ({
      ...prev,
      periods: prev.periods
        .map((p) => (p.id === periodId ? { ...p, ...patch } : p))
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    }));
  }

  function handleToggleSymptom(period: MenstrualPeriod, symptom: string) {
    const current = period.symptoms ?? [];
    const next = current.includes(symptom)
      ? current.filter((s) => s !== symptom)
      : [...current, symptom];
    handleUpdatePeriod(period.id, { symptoms: next });
  }

  function handleDeletePeriod(periodId: string) {
    updateCalendarData((prev) => ({
      ...prev,
      periods: prev.periods.filter((p) => p.id !== periodId),
    }));
    showToast("Registro de período removido.");
  }

  function handleSetPillStatus(dateIso: string, status: PillDayStatus | null) {
    updateCalendarData((prev) => {
      const nextLogs = { ...prev.pillLogs };
      if (status === null) {
        delete nextLogs[dateIso];
      } else {
        nextLogs[dateIso] = status;
      }
      return {
        ...prev,
        menstrualConfig: { ...prev.menstrualConfig, pillTrackingEnabled: true },
        pillLogs: nextLogs,
      };
    });
    if (status === "taken") showToast("Pílula marcada como tomada!");
    else if (status === "pause") showToast("Dia marcado como pausa.");
    else if (status === "missed") showToast("Dia marcado como esquecida.");
    else showToast("Marcação da pílula limpa.");
  }

  function handleChangePackType(packType: PillPackType) {
    const preset =
      packType === "21+7"
        ? { pillActiveDays: 21, pillPauseDays: 7 }
        : packType === "24+4"
          ? { pillActiveDays: 24, pillPauseDays: 4 }
          : packType === "28"
            ? { pillActiveDays: 28, pillPauseDays: 0 }
            : {
                pillActiveDays: data.menstrualConfig.pillActiveDays,
                pillPauseDays: data.menstrualConfig.pillPauseDays,
              };
    updateCalendarData((prev) => ({
      ...prev,
      menstrualConfig: {
        ...prev.menstrualConfig,
        pillPackType: packType,
        ...preset,
      },
    }));
  }

  function handleLogHormoneDose(status: HormoneLogStatus) {
    const entry: HormoneLogEntry = {
      id: `th-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: selectedDate,
      hormoneType: logHormoneType,
      method: logHormoneMethod,
      dose: logHormoneDose.trim() || undefined,
      site: logHormoneMethod === "injection" ? logHormoneSite : undefined,
      status,
      notes: logHormoneNotes.trim() || undefined,
    };

    updateCalendarData((prev) => ({
      ...prev,
      hormoneConfig: prev.hormoneConfig.scheduleStartDate
        ? { ...prev.hormoneConfig, enabled: true }
        : {
            ...prev.hormoneConfig,
            enabled: true,
            hormoneType: logHormoneType,
            method: logHormoneMethod,
            doseAmount: logHormoneDose.trim() || prev.hormoneConfig.doseAmount,
          },
      hormoneLogs: [...prev.hormoneLogs, entry].sort((a, b) =>
        b.date.localeCompare(a.date)
      ),
    }));

    setLogHormoneNotes("");
    const hLabel = HORMONE_TYPE_META[logHormoneType].label;
    showToast(
      status === "taken"
        ? `${hLabel} registrada em ${formatBrDate(selectedDate)}!`
        : `Dose de ${hLabel} marcada como pulada.`
    );
  }

  function handleDeleteHormoneLog(id: string) {
    updateCalendarData((prev) => ({
      ...prev,
      hormoneLogs: prev.hormoneLogs.filter((l) => l.id !== id),
    }));
    showToast("Registro de dose removido.");
  }

  const yearOptions = useMemo(() => {
    const arr: number[] = [];
    for (let y = MIN_YEAR; y <= MAX_YEAR; y++) arr.push(y);
    return arr;
  }, []);

  const upcomingEventsList = useMemo(() => {
    const items: Array<{ event: CalendarEvent; occurrenceDate: string }> = [];
    const startYear = todayParts.year;
    for (const ev of data.events) {
      if (!ev.repeatYearly) {
        if (ev.date >= todayIso) items.push({ event: ev, occurrenceDate: ev.date });
      } else {
        const [, m, d] = ev.date.split("-");
        const candidateThisYear = `${startYear}-${m}-${d}`;
        const occ =
          candidateThisYear >= todayIso
            ? candidateThisYear
            : `${Math.min(MAX_YEAR, startYear + 1)}-${m}-${d}`;
        items.push({ event: ev, occurrenceDate: occ });
      }
    }
    items.sort((a, b) => a.occurrenceDate.localeCompare(b.occurrenceDate));
    return items.slice(0, 8);
  }, [data.events, todayIso, todayParts.year]);

  return (
    <div className="cal-page">
      <div className="card-slot">
        <div className="welcome cal-hero spatial-card">
          <div className="welcome-copy">
            <h1 className="inline-icon-text">
              <CalendarIcon size={22} /> Calendário do mimi
            </h1>
            <p>
              Datas especiais até 2050, feriados do Brasil, aniversários,
              monitoramento menstrual e de pílulas e controle de hormonização
              (testosterona e estrogênio) em um só lugar.
            </p>
            <div className="cal-summary-pills">
              {nextHolidayFromToday && (
                <button
                  type="button"
                  className="cal-summary-pill"
                  onClick={() => jumpToDate(nextHolidayFromToday.date)}
                >
                  <SparkleIcon size={13} />
                  <span>
                    Próx. feriado: <strong>{nextHolidayFromToday.name}</strong>{" "}
                    ({formatBrDate(nextHolidayFromToday.date)})
                  </span>
                </button>
              )}
              {data.menstrualConfig.enabled && upcomingPredicted[0] && (
                <button
                  type="button"
                  className="cal-summary-pill"
                  onClick={() => {
                    jumpToDate(upcomingPredicted[0].startDate);
                    setActiveTab("menstrual");
                  }}
                >
                  <DropletIcon size={13} />
                  <span>
                    Próx. ciclo previsto:{" "}
                    <strong>{formatBrDate(upcomingPredicted[0].startDate)}</strong>
                  </span>
                </button>
              )}
              {data.menstrualConfig.pillTrackingEnabled && (
                <button
                  type="button"
                  className="cal-summary-pill"
                  onClick={() => {
                    jumpToDate(todayIso);
                    setActiveTab("menstrual");
                  }}
                >
                  <PillIcon size={13} />
                  <span>
                    Pílula hoje:{" "}
                    <strong>
                      {todayCycleStatus.pillStatus === "taken"
                        ? "Tomada"
                        : todayCycleStatus.pillStatus === "pause"
                          ? "Pausa"
                          : todayCycleStatus.pillStatus === "missed"
                            ? "Esquecida"
                            : todayCycleStatus.pillDayInPack
                              ? `Dia ${todayCycleStatus.pillDayInPack}`
                              : "Pendente"}
                    </strong>
                  </span>
                </button>
              )}
              {data.hormoneConfig.enabled && nextHormoneDate && (
                <button
                  type="button"
                  className="cal-summary-pill"
                  onClick={() => {
                    jumpToDate(nextHormoneDate);
                    setActiveTab("hormones");
                  }}
                >
                  <SyringeIcon size={13} />
                  <span>
                    Próx. {HORMONE_TYPE_META[data.hormoneConfig.hormoneType].label}:{" "}
                    <strong>{formatBrDate(nextHormoneDate)}</strong>
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <section className="card cal-board">
        <div className="cal-toolbar">
          <div className="cal-nav-group">
            <button
              type="button"
              className="soft-btn cal-arrow-btn"
              aria-label="Mês anterior"
              disabled={viewYear === MIN_YEAR && viewMonth === 1}
              onClick={() => navigateToMonth(viewYear, viewMonth - 1)}
            >
              ‹
            </button>

            <select
              className="cal-select"
              aria-label="Selecionar mês"
              value={viewMonth}
              onChange={(e) => setViewMonth(Number(e.target.value))}
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>

            <select
              className="cal-select cal-year-select"
              aria-label="Selecionar ano (até 2050)"
              value={viewYear}
              onChange={(e) => setViewYear(Number(e.target.value))}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="soft-btn cal-arrow-btn"
              aria-label="Próximo mês"
              disabled={viewYear === MAX_YEAR && viewMonth === 12}
              onClick={() => navigateToMonth(viewYear, viewMonth + 1)}
            >
              ›
            </button>
          </div>

          <button
            type="button"
            className="soft-btn cal-today-btn"
            onClick={() => jumpToDate(todayIso)}
          >
            Hoje
          </button>
        </div>

        <div className="cal-layer-bar" role="group" aria-label="Camadas do calendário">
          <button
            type="button"
            className={`pattern-chip ${showHolidays ? "active" : ""}`}
            aria-pressed={showHolidays}
            onClick={() => setShowHolidays((v) => !v)}
          >
            Feriados do Brasil
          </button>
          <button
            type="button"
            className={`pattern-chip ${showUserEvents ? "active" : ""}`}
            aria-pressed={showUserEvents}
            onClick={() => setShowUserEvents((v) => !v)}
          >
            Meus eventos
          </button>
          <button
            type="button"
            className={`pattern-chip ${data.menstrualConfig.enabled ? "active" : ""}`}
            aria-pressed={data.menstrualConfig.enabled}
            onClick={() =>
              updateCalendarData((prev) => ({
                ...prev,
                menstrualConfig: {
                  ...prev.menstrualConfig,
                  enabled: !prev.menstrualConfig.enabled,
                },
              }))
            }
          >
            Ciclo menstrual
          </button>
          <button
            type="button"
            className={`pattern-chip ${data.menstrualConfig.pillTrackingEnabled ? "active" : ""}`}
            aria-pressed={data.menstrualConfig.pillTrackingEnabled}
            onClick={() =>
              updateCalendarData((prev) => ({
                ...prev,
                menstrualConfig: {
                  ...prev.menstrualConfig,
                  pillTrackingEnabled:
                    !prev.menstrualConfig.pillTrackingEnabled,
                },
              }))
            }
          >
            Pílulas
          </button>
          <button
            type="button"
            className={`pattern-chip ${data.hormoneConfig.enabled ? "active" : ""}`}
            aria-pressed={data.hormoneConfig.enabled}
            onClick={() =>
              updateCalendarData((prev) => ({
                ...prev,
                hormoneConfig: {
                  ...prev.hormoneConfig,
                  enabled: !prev.hormoneConfig.enabled,
                },
              }))
            }
          >
            Hormonização (T/E)
          </button>
        </div>

        <div className="cal-weekdays" aria-hidden="true">
          {WEEKDAY_SHORT.map((wd) => (
            <div key={wd} className="cal-weekday">
              {wd}
            </div>
          ))}
        </div>

        <div className="cal-grid" role="grid" aria-label={`${MONTH_NAMES[viewMonth - 1]} ${viewYear}`}>
          {calendarCells.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty-${idx}`} className="cal-cell cal-cell-empty" />;
            }
            const { iso, day } = cell;
            const isToday = iso === todayIso;
            const isSelected = iso === selectedDate;
            const dayHolidays = showHolidays ? holidaysByDate.get(iso) ?? [] : [];
            const dayEvents = showUserEvents
              ? data.events.filter((ev) => eventMatchesDate(ev, iso))
              : [];
            const cycle = hydrated
              ? evaluateDayCycleStatus(
                  iso,
                  data.periods,
                  data.menstrualConfig,
                  data.pillLogs
                )
              : null;
            const hormone = hydrated
              ? evaluateDayHormoneStatus(
                  iso,
                  data.hormoneLogs,
                  data.hormoneConfig
                )
              : null;

            const hasNationalHoliday = dayHolidays.some(
              (h) => h.kind === "national"
            );

            const classNames = ["cal-cell"];
            if (isToday) classNames.push("is-today");
            if (isSelected) classNames.push("is-selected");
            if (cycle?.isLoggedPeriod) classNames.push("is-period");
            else if (cycle?.isPredictedPeriod) classNames.push("is-predicted-period");
            else if (cycle?.isFertileWindow) classNames.push("is-fertile");
            if (hasNationalHoliday) classNames.push("has-holiday");

            const tooltipParts: string[] = [formatBrDate(iso)];
            dayHolidays.forEach((h) => tooltipParts.push(h.name));
            dayEvents.forEach((ev) => tooltipParts.push(ev.title));
            if (cycle?.isLoggedPeriod) tooltipParts.push("Menstruação registrada");
            else if (cycle?.isPredictedPeriod) tooltipParts.push("Previsão menstrual");
            if (cycle?.pillStatus === "taken") tooltipParts.push("Pílula tomada");
            else if (cycle?.pillStatus === "missed") tooltipParts.push("Pílula esquecida");
            else if (cycle?.pillStatus === "pause") tooltipParts.push("Pausa da pílula");
            if (data.hormoneConfig.enabled && hormone) {
              hormone.logs.forEach((l) => {
                const hName = HORMONE_TYPE_META[l.hormoneType].label;
                const mName = HORMONE_METHOD_META[l.method].label;
                tooltipParts.push(
                  `${hName} (${mName}) — ${l.status === "taken" ? "Registrada" : "Pulada"}`
                );
              });
              if (hormone.logs.length === 0 && hormone.isScheduledDose) {
                tooltipParts.push(
                  `Dose prevista: ${HORMONE_TYPE_META[data.hormoneConfig.hormoneType].label}`
                );
              }
            }

            return (
              <button
                key={iso}
                type="button"
                className={classNames.join(" ")}
                title={tooltipParts.join(" · ")}
                aria-label={tooltipParts.join(", ")}
                aria-pressed={isSelected}
                onClick={() => setSelectedDate(iso)}
              >
                <div className="cal-cell-top">
                  <span className="cal-day-num">{day}</span>
                  {cycle?.pillStatus && (
                    <span
                      className={`cal-pill-dot status-${cycle.pillStatus}`}
                      aria-hidden="true"
                    />
                  )}
                </div>

                {dayHolidays.length > 0 && (
                  <span className="cal-holiday-label">
                    {dayHolidays[0].name}
                  </span>
                )}

                <div className="cal-cell-dots" aria-hidden="true">
                  {dayEvents.slice(0, 3).map((ev) => (
                    <span
                      key={ev.id}
                      className={`cal-dot ${EVENT_CATEGORY_META[ev.category].badgeClass}`}
                    />
                  ))}
                  {cycle?.isLoggedPeriod && (
                    <span className="cal-dot dot-period" />
                  )}
                  {!cycle?.isLoggedPeriod && cycle?.isPredictedPeriod && (
                    <span className="cal-dot dot-predicted" />
                  )}
                  {cycle?.isOvulationDay && (
                    <span className="cal-dot dot-ovulation" />
                  )}
                  {data.hormoneConfig.enabled &&
                    hormone?.logs.slice(0, 2).map((l) => (
                      <span
                        key={l.id}
                        className={`cal-dot ${HORMONE_TYPE_META[l.hormoneType].cssClass} ${
                          l.status === "skipped" ? "is-skipped" : ""
                        }`}
                      />
                    ))}
                  {data.hormoneConfig.enabled &&
                    hormone &&
                    hormone.logs.length === 0 &&
                    hormone.isScheduledDose && (
                      <span
                        className={`cal-dot dot-hormone-scheduled ${
                          HORMONE_TYPE_META[data.hormoneConfig.hormoneType].cssClass
                        }`}
                      />
                    )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="cal-legend">
          <span className="cal-legend-item">
            <i className="cal-legend-swatch swatch-holiday" /> Feriado
          </span>
          <span className="cal-legend-item">
            <i className="cal-legend-swatch swatch-event" /> Aniversário / Evento
          </span>
          <span className="cal-legend-item">
            <i className="cal-legend-swatch swatch-period" /> Menstruação
          </span>
          <span className="cal-legend-item">
            <i className="cal-legend-swatch swatch-predicted" /> Período futuro
          </span>
          <span className="cal-legend-item">
            <i className="cal-legend-swatch swatch-fertile" /> Janela fértil
          </span>
          <span className="cal-legend-item">
            <i className="cal-legend-swatch swatch-pill" /> Pílula
          </span>
          <span className="cal-legend-item">
            <i className="cal-legend-swatch swatch-hormone-t" /> Testosterona
          </span>
          <span className="cal-legend-item">
            <i className="cal-legend-swatch swatch-hormone-e" /> Estrogênio
          </span>
        </div>
      </section>

      <section className="card cal-workbench">
        <div className="cal-selected-head">
          <div>
            <span className="cal-selected-eyebrow">Dia selecionado</span>
            <h2>{formatLongDate(selectedDate)}</h2>
          </div>

          <div className="cal-quick-day-actions">
            <button
              type="button"
              className="soft-btn inline-icon-text"
              onClick={() => {
                handleMarkPeriodStart(selectedDate);
                setActiveTab("menstrual");
              }}
            >
              <DropletIcon size={14} /> Veio neste dia
            </button>
            <button
              type="button"
              className="soft-btn inline-icon-text"
              onClick={() => {
                handleMarkPeriodEnd(selectedDate);
                setActiveTab("menstrual");
              }}
            >
              <FlowerIcon size={14} /> Acabou neste dia
            </button>
            <button
              type="button"
              className="soft-btn inline-icon-text"
              onClick={() => setActiveTab("hormones")}
            >
              <SyringeIcon size={14} /> Dose TH
            </button>
          </div>
        </div>

        {selectedHolidays.length > 0 && (
          <div className="cal-day-holidays">
            {selectedHolidays.map((h) => (
              <span
                key={`${h.date}-${h.name}`}
                className={`cal-holiday-pill ${h.kind}`}
              >
                <SparkleIcon size={13} />
                <span>
                  {h.name}{" "}
                  <small>
                    ({h.kind === "national" ? "Feriado nacional" : "Data comemorativa"})
                  </small>
                </span>
              </span>
            ))}
          </div>
        )}

        <div className="feed-tabs cal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "events"}
            className={`feed-tab ${activeTab === "events" ? "active" : ""}`}
            onClick={() => setActiveTab("events")}
          >
            Eventos & Datas
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "menstrual"}
            className={`feed-tab ${activeTab === "menstrual" ? "active" : ""}`}
            onClick={() => setActiveTab("menstrual")}
          >
            Menstruação & Pílula
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "hormones"}
            className={`feed-tab ${activeTab === "hormones" ? "active" : ""}`}
            onClick={() => setActiveTab("hormones")}
          >
            Hormonização
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "holidays"}
            className={`feed-tab ${activeTab === "holidays" ? "active" : ""}`}
            onClick={() => setActiveTab("holidays")}
          >
            Feriados {viewYear}
          </button>
        </div>

        {activeTab === "events" && (
          <div className="cal-tab-panel">
            <div className="cal-panel-section">
              <h3>Eventos em {formatBrDate(selectedDate)}</h3>
              {selectedEvents.length > 0 ? (
                <div className="cal-list">
                  {selectedEvents.map((ev) => (
                    <div key={ev.id} className="cal-item-row">
                      <div className="cal-item-main">
                        <span
                          className={`cal-cat-badge ${EVENT_CATEGORY_META[ev.category].badgeClass}`}
                        >
                          {EVENT_CATEGORY_META[ev.category].label}
                        </span>
                        <strong>{ev.title}</strong>
                        {ev.time && <span className="cal-item-meta">{ev.time}</span>}
                        {ev.repeatYearly && (
                          <span className="cal-item-meta">· Anual</span>
                        )}
                        {ev.notes && <p className="cal-item-notes">{ev.notes}</p>}
                      </div>
                      <button
                        type="button"
                        className="comment-delete"
                        onClick={() => handleDeleteEvent(ev.id)}
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="cal-empty-copy">
                  Nenhum evento pessoal marcado para este dia ainda.
                </p>
              )}
            </div>

            <form className="cal-form-box" onSubmit={handleAddEvent}>
              <h3>Adicionar evento ou aniversário</h3>
              <div className="cal-form-grid">
                <label className="cal-field">
                  <span>Título</span>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    placeholder="Ex: Aniversário da Lua, Dentista, Viagem..."
                  />
                </label>

                <label className="cal-field">
                  <span>Tipo</span>
                  <select
                    value={eventCategory}
                    onChange={(e) => {
                      const cat = e.target.value as CalendarEventCategory;
                      setEventCategory(cat);
                      if (cat === "birthday") setEventRepeatYearly(true);
                    }}
                  >
                    <option value="birthday">Aniversário</option>
                    <option value="appointment">Data marcada</option>
                    <option value="reminder">Lembrete</option>
                    <option value="special">Data especial</option>
                  </select>
                </label>

                <label className="cal-field">
                  <span>Data (até 2050)</span>
                  <input
                    type="date"
                    min="1970-01-01"
                    max="2050-12-31"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) jumpToDate(e.target.value);
                    }}
                  />
                </label>

                <label className="cal-field">
                  <span>Horário (opcional)</span>
                  <input
                    type="time"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                  />
                </label>
              </div>

              <label className="cal-field">
                <span>Observações (opcional)</span>
                <input
                  type="text"
                  maxLength={140}
                  value={eventNotes}
                  onChange={(e) => setEventNotes(e.target.value)}
                  placeholder="Presente, endereço ou detalhe fofo..."
                />
              </label>

              <div className="cal-form-footer">
                <label className="cal-check-row">
                  <input
                    type="checkbox"
                    checked={eventRepeatYearly}
                    onChange={(e) => setEventRepeatYearly(e.target.checked)}
                  />
                  <span>Repetir todo ano até 2050 (ótimo para aniversários)</span>
                </label>

                <button type="submit" className="primary-btn inline-icon-text">
                  <PlusIcon size={15} /> Salvar evento
                </button>
              </div>
            </form>

            {upcomingEventsList.length > 0 && (
              <div className="cal-panel-section">
                <h3>Próximos aniversários e datas marcadas</h3>
                <div className="cal-list">
                  {upcomingEventsList.map(({ event, occurrenceDate }) => (
                    <button
                      key={`${event.id}-${occurrenceDate}`}
                      type="button"
                      className="cal-item-row cal-item-clickable"
                      onClick={() => jumpToDate(occurrenceDate)}
                    >
                      <div className="cal-item-main">
                        <span
                          className={`cal-cat-badge ${EVENT_CATEGORY_META[event.category].badgeClass}`}
                        >
                          {EVENT_CATEGORY_META[event.category].label}
                        </span>
                        <strong>{event.title}</strong>
                      </div>
                      <span className="cal-item-meta">
                        {formatBrDate(occurrenceDate)}
                        {event.time ? ` · ${event.time}` : ""}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "menstrual" && (
          <div className="cal-tab-panel">
            {/* Day cycle & symptoms editor */}
            <div className="cal-panel-section">
              <div className="cal-section-head-row">
                <h3>Ciclo em {formatBrDate(selectedDate)}</h3>
                <div className="cal-metrics-inline">
                  <span>Ciclo médio: <strong>{cycleMetrics.effectiveCycleDays} dias</strong></span>
                  <span>Duração média: <strong>{cycleMetrics.effectivePeriodDays} dias</strong></span>
                </div>
              </div>

              <div className="cal-cycle-actions">
                <button
                  type="button"
                  className={`soft-btn inline-icon-text ${selectedCycle.isPeriodStart ? "active" : ""}`}
                  onClick={() => handleMarkPeriodStart(selectedDate)}
                >
                  <DropletIcon size={15} /> Menstruação veio neste dia
                </button>
                <button
                  type="button"
                  className={`soft-btn inline-icon-text ${selectedCycle.isPeriodEnd ? "active" : ""}`}
                  onClick={() => handleMarkPeriodEnd(selectedDate)}
                >
                  <FlowerIcon size={15} /> Menstruação acabou neste dia
                </button>
              </div>

              {selectedCycle.isPredictedPeriod && !selectedCycle.isLoggedPeriod && (
                <div className="cal-info-banner">
                  Este dia está dentro de um <strong>período futuro previsto</strong> com base no seu ciclo de {cycleMetrics.effectiveCycleDays} dias.
                </div>
              )}

              {selectedPeriodRecord && (
                <div className="cal-period-editor">
                  <div className="cal-section-head-row">
                    <strong>
                      Período registrado: {formatBrDate(selectedPeriodRecord.startDate)}{" "}
                      →{" "}
                      {selectedPeriodRecord.endDate
                        ? formatBrDate(selectedPeriodRecord.endDate)
                        : "Em aberto (marque quando acabar)"}
                    </strong>
                    <button
                      type="button"
                      className="comment-delete"
                      onClick={() => handleDeletePeriod(selectedPeriodRecord.id)}
                    >
                      Excluir período
                    </button>
                  </div>

                  <div className="cal-form-grid">
                    <label className="cal-field">
                      <span>Data que veio</span>
                      <input
                        type="date"
                        max="2050-12-31"
                        value={selectedPeriodRecord.startDate}
                        onChange={(e) => {
                          if (e.target.value) {
                            handleUpdatePeriod(selectedPeriodRecord.id, {
                              startDate: e.target.value,
                            });
                          }
                        }}
                      />
                    </label>
                    <label className="cal-field">
                      <span>Data que acabou</span>
                      <input
                        type="date"
                        min={selectedPeriodRecord.startDate}
                        max="2050-12-31"
                        value={selectedPeriodRecord.endDate ?? ""}
                        onChange={(e) =>
                          handleUpdatePeriod(selectedPeriodRecord.id, {
                            endDate: e.target.value || null,
                          })
                        }
                      />
                    </label>
                    <label className="cal-field">
                      <span>Fluxo</span>
                      <select
                        value={selectedPeriodRecord.flow ?? "medium"}
                        onChange={(e) =>
                          handleUpdatePeriod(selectedPeriodRecord.id, {
                            flow: e.target.value as FlowLevel,
                          })
                        }
                      >
                        <option value="light">Leve</option>
                        <option value="medium">Moderado</option>
                        <option value="heavy">Intenso</option>
                      </select>
                    </label>
                  </div>

                  <div className="cal-symptoms-wrap">
                    <span className="cal-field-label">Sintomas e humor</span>
                    <div className="cal-chip-row">
                      {SYMPTOM_OPTIONS.map((sym) => {
                        const active =
                          selectedPeriodRecord.symptoms?.includes(sym) ?? false;
                        return (
                          <button
                            key={sym}
                            type="button"
                            className={`pattern-chip ${active ? "active" : ""}`}
                            aria-pressed={active}
                            onClick={() =>
                              handleToggleSymptom(selectedPeriodRecord, sym)
                            }
                          >
                            {sym}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Pill Tracking INSIDE Menstrual Section */}
            <div className="cal-panel-section cal-pill-box">
              <div className="cal-section-head-row">
                <h3 className="inline-icon-text">
                  <PillIcon size={16} /> Monitoramento de pílulas
                </h3>
                {selectedCycle.pillDayInPack && (
                  <span className="cal-pack-badge">
                    Dia {selectedCycle.pillDayInPack} da cartela (
                    {selectedCycle.scheduledPillKind === "active"
                      ? "Ativa"
                      : "Pausa"}
                    )
                  </span>
                )}
              </div>

              <div className="cal-chip-row">
                <button
                  type="button"
                  className={`pattern-chip ${selectedCycle.pillStatus === "taken" ? "active" : ""}`}
                  onClick={() => handleSetPillStatus(selectedDate, "taken")}
                >
                  Tomei a pílula
                </button>
                <button
                  type="button"
                  className={`pattern-chip ${selectedCycle.pillStatus === "pause" ? "active" : ""}`}
                  onClick={() => handleSetPillStatus(selectedDate, "pause")}
                >
                  Dia de pausa
                </button>
                <button
                  type="button"
                  className={`pattern-chip ${selectedCycle.pillStatus === "missed" ? "active" : ""}`}
                  onClick={() => handleSetPillStatus(selectedDate, "missed")}
                >
                  Esqueci
                </button>
                {selectedCycle.pillStatus && (
                  <button
                    type="button"
                    className="pattern-chip"
                    onClick={() => handleSetPillStatus(selectedDate, null)}
                  >
                    Limpar
                  </button>
                )}
              </div>

              <div className="cal-form-grid">
                <label className="cal-field">
                  <span>Tipo de cartela</span>
                  <select
                    value={data.menstrualConfig.pillPackType}
                    onChange={(e) =>
                      handleChangePackType(e.target.value as PillPackType)
                    }
                  >
                    <option value="21+7">21 ativas + 7 dias de pausa</option>
                    <option value="24+4">24 ativas + 4 dias de pausa</option>
                    <option value="28">28 dias contínuos</option>
                    <option value="custom">Personalizado</option>
                  </select>
                </label>

                <label className="cal-field">
                  <span>Horário da pílula</span>
                  <input
                    type="time"
                    value={data.menstrualConfig.pillReminderTime}
                    onChange={(e) =>
                      updateCalendarData((prev) => ({
                        ...prev,
                        menstrualConfig: {
                          ...prev.menstrualConfig,
                          pillReminderTime: e.target.value,
                        },
                      }))
                    }
                  />
                </label>

                {data.menstrualConfig.pillPackType === "custom" && (
                  <>
                    <label className="cal-field">
                      <span>Dias ativos</span>
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={data.menstrualConfig.pillActiveDays}
                        onChange={(e) =>
                          updateCalendarData((prev) => ({
                            ...prev,
                            menstrualConfig: {
                              ...prev.menstrualConfig,
                              pillActiveDays: Math.max(
                                1,
                                Number(e.target.value) || 21
                              ),
                            },
                          }))
                        }
                      />
                    </label>
                    <label className="cal-field">
                      <span>Dias de pausa</span>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={data.menstrualConfig.pillPauseDays}
                        onChange={(e) =>
                          updateCalendarData((prev) => ({
                            ...prev,
                            menstrualConfig: {
                              ...prev.menstrualConfig,
                              pillPauseDays: Math.max(
                                0,
                                Number(e.target.value) || 0
                              ),
                            },
                          }))
                        }
                      />
                    </label>
                  </>
                )}

                <div className="cal-field cal-field-action">
                  <span>Início da cartela atual</span>
                  <div className="cal-chip-row">
                    <button
                      type="button"
                      className="soft-btn"
                      onClick={() => {
                        updateCalendarData((prev) => ({
                          ...prev,
                          menstrualConfig: {
                            ...prev.menstrualConfig,
                            pillTrackingEnabled: true,
                            pillPackStartDate: selectedDate,
                          },
                        }));
                        showToast(
                          `Cartela iniciada em ${formatBrDate(selectedDate)}`
                        );
                      }}
                    >
                      Iniciar em {formatBrDate(selectedDate)}
                    </button>
                    {data.menstrualConfig.pillPackStartDate && (
                      <button
                        type="button"
                        className="comment-delete"
                        onClick={() => {
                          updateCalendarData((prev) => ({
                            ...prev,
                            menstrualConfig: {
                              ...prev.menstrualConfig,
                              pillPackStartDate: null,
                            },
                          }));
                          showToast("Início da cartela limpo.");
                        }}
                      >
                        Limpar cartela
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Cycle settings + Backfill old periods + Future predictions */}
            <div className="cal-panel-section">
              <h3>Configuração do ciclo & registrar período antigo</h3>
              <div className="cal-form-grid">
                <label className="cal-field">
                  <span>Ciclo padrão (dias)</span>
                  <input
                    type="number"
                    min={20}
                    max={45}
                    value={data.menstrualConfig.averageCycleDays}
                    onChange={(e) =>
                      updateCalendarData((prev) => ({
                        ...prev,
                        menstrualConfig: {
                          ...prev.menstrualConfig,
                          averageCycleDays: Math.min(
                            45,
                            Math.max(20, Number(e.target.value) || 28)
                          ),
                        },
                      }))
                    }
                  />
                </label>

                <label className="cal-field">
                  <span>Duração padrão (dias)</span>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={data.menstrualConfig.averagePeriodDays}
                    onChange={(e) =>
                      updateCalendarData((prev) => ({
                        ...prev,
                        menstrualConfig: {
                          ...prev.menstrualConfig,
                          averagePeriodDays: Math.min(
                            10,
                            Math.max(2, Number(e.target.value) || 5)
                          ),
                        },
                      }))
                    }
                  />
                </label>

                <label className="cal-check-row cal-field-check">
                  <input
                    type="checkbox"
                    checked={data.menstrualConfig.showFertileWindow}
                    onChange={(e) =>
                      updateCalendarData((prev) => ({
                        ...prev,
                        menstrualConfig: {
                          ...prev.menstrualConfig,
                          showFertileWindow: e.target.checked,
                        },
                      }))
                    }
                  />
                  <span>Mostrar janela fértil</span>
                </label>
              </div>

              <form className="cal-backfill-form" onSubmit={handleAddBackfillPeriod}>
                <div className="cal-form-grid">
                  <label className="cal-field">
                    <span>Início (antigo ou atual)</span>
                    <input
                      type="date"
                      required
                      max="2050-12-31"
                      value={backfillStart}
                      onChange={(e) => setBackfillStart(e.target.value)}
                    />
                  </label>
                  <label className="cal-field">
                    <span>Fim (opcional)</span>
                    <input
                      type="date"
                      min={backfillStart || undefined}
                      max="2050-12-31"
                      value={backfillEnd}
                      onChange={(e) => setBackfillEnd(e.target.value)}
                    />
                  </label>
                  <label className="cal-field">
                    <span>Fluxo</span>
                    <select
                      value={backfillFlow}
                      onChange={(e) =>
                        setBackfillFlow(e.target.value as FlowLevel)
                      }
                    >
                      <option value="light">Leve</option>
                      <option value="medium">Moderado</option>
                      <option value="heavy">Intenso</option>
                    </select>
                  </label>
                </div>
                <button type="submit" className="soft-btn inline-icon-text">
                  <PlusIcon size={14} /> Salvar período no histórico
                </button>
              </form>
            </div>

            <div className="cal-two-col-lists">
              <div className="cal-panel-section">
                <h3>Períodos antigos e registrados</h3>
                {data.periods.length > 0 ? (
                  <div className="cal-list">
                    {[...data.periods]
                      .sort((a, b) => b.startDate.localeCompare(a.startDate))
                      .map((p) => {
                        const dur = p.endDate
                          ? diffDaysIso(p.startDate, p.endDate) + 1
                          : null;
                        return (
                          <div key={p.id} className="cal-item-row">
                            <button
                              type="button"
                              className="cal-item-link"
                              onClick={() => jumpToDate(p.startDate)}
                            >
                              <strong>
                                {formatBrDate(p.startDate)} →{" "}
                                {p.endDate ? formatBrDate(p.endDate) : "Em aberto"}
                              </strong>
                              <span>
                                {dur ? `${dur} dias` : "Aguardando fim"} ·{" "}
                                {p.flow === "light"
                                  ? "Leve"
                                  : p.flow === "heavy"
                                    ? "Intenso"
                                    : "Moderado"}
                              </span>
                            </button>
                            <button
                              type="button"
                              className="comment-delete"
                              onClick={() => handleDeletePeriod(p.id)}
                            >
                              Excluir
                            </button>
                          </div>
                        );
                      })}
                  </div>
                ) : (
                  <p className="cal-empty-copy">
                    Marque “Veio neste dia” ou cadastre um período antigo para
                    calcular automaticamente seus ciclos futuros.
                  </p>
                )}
              </div>

              <div className="cal-panel-section">
                <h3>Períodos futuros previstos</h3>
                {upcomingPredicted.length > 0 ? (
                  <div className="cal-list">
                    {upcomingPredicted.map((pred) => (
                      <button
                        key={pred.startDate}
                        type="button"
                        className="cal-item-row cal-item-clickable"
                        onClick={() => jumpToDate(pred.startDate)}
                      >
                        <div className="cal-item-main">
                          <strong>
                            {formatBrDate(pred.startDate)} →{" "}
                            {formatBrDate(pred.endDate)}
                          </strong>
                          <span className="cal-item-meta">
                            Ovulação est.: {formatBrDate(pred.ovulationDate)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="cal-empty-copy">
                    Assim que você registrar ao menos 1 período, as previsões
                    futuras aparecerão aqui e no calendário até 2050.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "hormones" && (
          <div className="cal-tab-panel">
            <div className="cal-panel-section">
              <div className="cal-section-head-row">
                <h3 className="inline-icon-text">
                  <SyringeIcon size={16} /> Registrar hormonização em{" "}
                  {formatBrDate(selectedDate)}
                </h3>
                {lastInjectionSite && (
                  <span className="cal-pack-badge">
                    Última aplicação: {lastInjectionSite}
                  </span>
                )}
              </div>

              {selectedHormoneStatus.logs.length > 0 && (
                <div className="cal-list">
                  {selectedHormoneStatus.logs.map((entry) => (
                    <div key={entry.id} className="cal-item-row">
                      <div className="cal-item-main">
                        <span
                          className={`cal-cat-badge ${HORMONE_TYPE_META[entry.hormoneType].cssClass}`}
                        >
                          {HORMONE_TYPE_META[entry.hormoneType].label}
                        </span>
                        <strong>{HORMONE_METHOD_META[entry.method].label}</strong>
                        {entry.dose && (
                          <span className="cal-item-meta">{entry.dose}</span>
                        )}
                        {entry.site && (
                          <span className="cal-item-meta">· {entry.site}</span>
                        )}
                        <span className="cal-item-meta">
                          · {entry.status === "taken" ? "Aplicada / Tomada" : "Pulada"}
                        </span>
                        {entry.notes && (
                          <p className="cal-item-notes">{entry.notes}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        className="comment-delete"
                        onClick={() => handleDeleteHormoneLog(entry.id)}
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {selectedHormoneStatus.isScheduledDose &&
                selectedHormoneStatus.logs.length === 0 && (
                  <div className="cal-info-banner">
                    Dose prevista para hoje na sua rotina de{" "}
                    <strong>
                      {HORMONE_TYPE_META[data.hormoneConfig.hormoneType].label}
                    </strong>{" "}
                    ({HORMONE_METHOD_META[data.hormoneConfig.method].label}).
                  </div>
                )}

              <div className="cal-form-box">
                <div className="cal-symptoms-wrap">
                  <span className="cal-field-label">Hormônio</span>
                  <div className="cal-chip-row">
                    {(["testosterone", "estrogen"] as HormoneType[]).map((ht) => (
                      <button
                        key={ht}
                        type="button"
                        className={`pattern-chip ${logHormoneType === ht ? "active" : ""}`}
                        aria-pressed={logHormoneType === ht}
                        onClick={() => setLogHormoneType(ht)}
                      >
                        {HORMONE_TYPE_META[ht].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="cal-symptoms-wrap">
                  <span className="cal-field-label">Forma de uso</span>
                  <div className="cal-chip-row">
                    {(
                      ["pill", "injection", "gel", "patch"] as HormoneMethod[]
                    ).map((hm) => (
                      <button
                        key={hm}
                        type="button"
                        className={`pattern-chip ${logHormoneMethod === hm ? "active" : ""}`}
                        aria-pressed={logHormoneMethod === hm}
                        onClick={() => setLogHormoneMethod(hm)}
                      >
                        {HORMONE_METHOD_META[hm].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="cal-form-grid">
                  <label className="cal-field">
                    <span>Dosagem (opcional)</span>
                    <input
                      type="text"
                      maxLength={40}
                      value={logHormoneDose}
                      onChange={(e) => setLogHormoneDose(e.target.value)}
                      placeholder={
                        logHormoneType === "testosterone"
                          ? "Ex: 200 mg / 1 mL"
                          : "Ex: 2 mg ou 1 ampola"
                      }
                    />
                  </label>

                  {logHormoneMethod === "injection" && (
                    <label className="cal-field">
                      <span>Local da aplicação</span>
                      <select
                        value={logHormoneSite}
                        onChange={(e) => setLogHormoneSite(e.target.value)}
                      >
                        {INJECTION_SITES.map((site) => (
                          <option key={site} value={site}>
                            {site}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className="cal-field">
                    <span>Observações (opcional)</span>
                    <input
                      type="text"
                      maxLength={120}
                      value={logHormoneNotes}
                      onChange={(e) => setLogHormoneNotes(e.target.value)}
                      placeholder="Como você se sentiu, exame, lote..."
                    />
                  </label>
                </div>

                <div className="cal-cycle-actions">
                  <button
                    type="button"
                    className="primary-btn inline-icon-text"
                    onClick={() => handleLogHormoneDose("taken")}
                  >
                    <PlusIcon size={15} /> Registrar aplicada / tomada
                  </button>
                  <button
                    type="button"
                    className="soft-btn"
                    onClick={() => handleLogHormoneDose("skipped")}
                  >
                    Marcar como pulada
                  </button>
                </div>
              </div>
            </div>

            <div className="cal-panel-section cal-pill-box">
              <h3>Rotina e previsão automática até 2050</h3>
              <div className="cal-symptoms-wrap">
                <span className="cal-field-label">Frequência rápida</span>
                <div className="cal-chip-row">
                  {[
                    { days: 1, label: "Diária (1 dia)" },
                    { days: 7, label: "Semanal (7d)" },
                    { days: 14, label: "Quinzenal (14d)" },
                    { days: 21, label: "21 dias" },
                    { days: 90, label: "Trimestral (90d)" },
                  ].map((freq) => (
                    <button
                      key={freq.days}
                      type="button"
                      className={`pattern-chip ${
                        data.hormoneConfig.intervalDays === freq.days
                          ? "active"
                          : ""
                      }`}
                      onClick={() =>
                        updateCalendarData((prev) => ({
                          ...prev,
                          hormoneConfig: {
                            ...prev.hormoneConfig,
                            intervalDays: freq.days,
                          },
                        }))
                      }
                    >
                      {freq.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cal-form-grid">
                <label className="cal-field">
                  <span>Medicamento / Fórmula (opcional)</span>
                  <input
                    type="text"
                    maxLength={60}
                    value={data.hormoneConfig.medicationLabel}
                    onChange={(e) =>
                      updateCalendarData((prev) => ({
                        ...prev,
                        hormoneConfig: {
                          ...prev.hormoneConfig,
                          medicationLabel: e.target.value,
                        },
                      }))
                    }
                    placeholder="Ex: Cipionato, Valerato, Perlutan, Nebido..."
                  />
                </label>

                <label className="cal-field">
                  <span>Intervalo personalizado (dias)</span>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={data.hormoneConfig.intervalDays}
                    onChange={(e) =>
                      updateCalendarData((prev) => ({
                        ...prev,
                        hormoneConfig: {
                          ...prev.hormoneConfig,
                          intervalDays: Math.min(
                            180,
                            Math.max(1, Number(e.target.value) || 1)
                          ),
                        },
                      }))
                    }
                  />
                </label>

                <label className="cal-field">
                  <span>Horário do lembrete</span>
                  <input
                    type="time"
                    value={data.hormoneConfig.reminderTime}
                    onChange={(e) =>
                      updateCalendarData((prev) => ({
                        ...prev,
                        hormoneConfig: {
                          ...prev.hormoneConfig,
                          reminderTime: e.target.value,
                        },
                      }))
                    }
                  />
                </label>

                <div className="cal-field cal-field-action">
                  <span>Início da rotina de doses</span>
                  <div className="cal-chip-row">
                    <button
                      type="button"
                      className="soft-btn"
                      onClick={() => {
                        updateCalendarData((prev) => ({
                          ...prev,
                          hormoneConfig: {
                            ...prev.hormoneConfig,
                            enabled: true,
                            hormoneType: logHormoneType,
                            method: logHormoneMethod,
                            doseAmount:
                              logHormoneDose.trim() ||
                              prev.hormoneConfig.doseAmount,
                            scheduleStartDate: selectedDate,
                          },
                        }));
                        showToast(
                          `Rotina de ${HORMONE_TYPE_META[logHormoneType].label} iniciada em ${formatBrDate(selectedDate)}`
                        );
                      }}
                    >
                      Iniciar em {formatBrDate(selectedDate)}
                    </button>
                    {data.hormoneConfig.scheduleStartDate && (
                      <button
                        type="button"
                        className="comment-delete"
                        onClick={() => {
                          updateCalendarData((prev) => ({
                            ...prev,
                            hormoneConfig: {
                              ...prev.hormoneConfig,
                              scheduleStartDate: null,
                            },
                          }));
                          showToast("Rotina de doses limpa.");
                        }}
                      >
                        Limpar rotina
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="cal-two-col-lists">
              <div className="cal-panel-section">
                <h3>Histórico de doses</h3>
                {data.hormoneLogs.length > 0 ? (
                  <div className="cal-list">
                    {[...data.hormoneLogs]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .slice(0, 12)
                      .map((l) => (
                        <div key={l.id} className="cal-item-row">
                          <button
                            type="button"
                            className="cal-item-link"
                            onClick={() => jumpToDate(l.date)}
                          >
                            <strong>
                              {formatBrDate(l.date)} ·{" "}
                              {HORMONE_TYPE_META[l.hormoneType].label}
                            </strong>
                            <span>
                              {HORMONE_METHOD_META[l.method].label}
                              {l.dose ? ` · ${l.dose}` : ""}
                              {l.site ? ` · ${l.site}` : ""}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="comment-delete"
                            onClick={() => handleDeleteHormoneLog(l.id)}
                          >
                            Remover
                          </button>
                        </div>
                      ))}
                  </div>
                ) : (
                  <p className="cal-empty-copy">
                    Nenhuma dose registrada ainda. Escolha Testosterona ou
                    Estrogênio acima para começar.
                  </p>
                )}
              </div>

              <div className="cal-panel-section">
                <h3>Próximas doses previstas</h3>
                {upcomingHormoneDates.length > 0 ? (
                  <div className="cal-list">
                    {upcomingHormoneDates.map((d) => (
                      <button
                        key={d}
                        type="button"
                        className="cal-item-row cal-item-clickable"
                        onClick={() => jumpToDate(d)}
                      >
                        <div className="cal-item-main">
                          <span
                            className={`cal-cat-badge ${
                              HORMONE_TYPE_META[data.hormoneConfig.hormoneType]
                                .cssClass
                            }`}
                          >
                            {
                              HORMONE_TYPE_META[data.hormoneConfig.hormoneType]
                                .label
                            }
                          </span>
                          <strong>{formatBrDate(d)}</strong>
                        </div>
                        <span className="cal-item-meta">
                          {HORMONE_METHOD_META[data.hormoneConfig.method].label}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="cal-empty-copy">
                    Clique em “Iniciar em …” na rotina para projetar suas
                    próximas doses no calendário até 2050.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "holidays" && (
          <div className="cal-tab-panel">
            <div className="cal-panel-section">
              <h3>Feriados e datas comemorativas do Brasil em {viewYear}</h3>
              <div className="cal-list">
                {yearHolidays.map((h) => (
                  <button
                    key={`${h.date}-${h.name}`}
                    type="button"
                    className="cal-item-row cal-item-clickable"
                    onClick={() => jumpToDate(h.date)}
                  >
                    <div className="cal-item-main">
                      <span className={`cal-cat-badge holiday-${h.kind}`}>
                        {h.kind === "national" ? "Feriado" : "Comemorativa"}
                      </span>
                      <strong>{h.name}</strong>
                    </div>
                    <span className="cal-item-meta">{formatBrDate(h.date)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
