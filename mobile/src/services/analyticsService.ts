import { API_ENDPOINTS } from '@studywithus/shared/api';
import type {
  StudyHeatmapDay,
  StudySummary,
  SubjectDistribution,
} from '@studywithus/shared/types';

import { api } from './api';

export const SUBJECT_CHART_PALETTE = [
  '#7c3aed', // violet-600
  '#a855f7', // purple-500
  '#6366f1', // indigo-500
  '#0d9488', // teal-600
  '#d97706', // amber-600
  '#e11d48', // rose-600
  '#8b5cf6', // violet-500
  '#0891b2', // cyan-600
] as const;

export const SUMMARY_WINDOW_OPTIONS = [7, 30, 90, 365] as const;
export type SummaryWindowDays = (typeof SUMMARY_WINDOW_OPTIONS)[number];

const HEATMAP_LIGHT_COLORS = [
  '#f3effa', // level 0
  '#ddd6fe', // level 1
  '#c084fc', // level 2
  '#9333ea', // level 3
  '#5b21b6', // level 4
] as const;

const HEATMAP_DARK_COLORS = [
  '#1d172c', // level 0
  '#3b2369', // level 1
  '#6d28d9', // level 2
  '#9333ea', // level 3
  '#c084fc', // level 4
] as const;

const PT_BR_MONTHS_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
] as const;

const PT_BR_MONTH_HEADERS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface HeatmapWeekColumn {
  weekIndex: number;
  monthLabel: string | null;
  days: Array<StudyHeatmapDay | null>;
}

export interface SubjectChartSegment {
  subject: string;
  totalMinutes: number;
  totalHours: number;
  sessionsCount: number;
  percentage: number;
  color: string;
  strokeDasharray: string;
  strokeDashoffset: number;
}

export async function getStudySummary(days = 30): Promise<StudySummary> {
  const response = await api.get<StudySummary>(API_ENDPOINTS.ANALYTICS.STUDY_SUMMARY, {
    params: { days },
  });
  return response.data;
}

export async function getStudyHeatmap(year?: number): Promise<StudyHeatmapDay[]> {
  const response = await api.get<StudyHeatmapDay[]>(
    API_ENDPOINTS.ANALYTICS.HEATMAP,
    year !== undefined ? { params: { year } } : undefined,
  );
  return response.data;
}

export async function getSubjectDistribution(): Promise<SubjectDistribution[]> {
  const response = await api.get<SubjectDistribution[]>(API_ENDPOINTS.ANALYTICS.SUBJECTS);
  return response.data;
}

function formatUtcDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildHeatmapGrid(
  days: StudyHeatmapDay[],
  year?: number,
  referenceDate: Date = new Date(),
): HeatmapWeekColumn[] {
  const dayMap = new Map<string, StudyHeatmapDay>();
  for (const day of days) {
    if (day && typeof day.date === 'string') {
      dayMap.set(day.date, day);
    }
  }

  let startUtcMs: number;
  let endUtcMs: number;

  if (year !== undefined && Number.isInteger(year)) {
    startUtcMs = Date.UTC(year, 0, 1);
    endUtcMs = Date.UTC(year, 11, 31);
  } else {
    endUtcMs = Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate(),
    );
    startUtcMs = endUtcMs - 364 * MS_PER_DAY;
  }

  const startDate = new Date(startUtcMs);
  const leadingNulls = startDate.getUTCDay(); // 0 = Sun .. 6 = Sat

  const flatSlots: Array<StudyHeatmapDay | null> = [];
  for (let i = 0; i < leadingNulls; i += 1) {
    flatSlots.push(null);
  }

  for (let currentMs = startUtcMs; currentMs <= endUtcMs; currentMs += MS_PER_DAY) {
    const dateKey = formatUtcDateKey(new Date(currentMs));
    const existing = dayMap.get(dateKey);
    if (existing) {
      flatSlots.push(existing);
    } else {
      flatSlots.push({
        date: dateKey,
        minutes: 0,
        sessionsCount: 0,
        intensityLevel: 0,
      });
    }
  }

  while (flatSlots.length % 7 !== 0) {
    flatSlots.push(null);
  }

  const weeks: HeatmapWeekColumn[] = [];
  let lastLabeledMonthKey: string | null = null;

  for (let i = 0; i < flatSlots.length; i += 7) {
    const weekDays = flatSlots.slice(i, i + 7);
    const weekIndex = i / 7;

    let monthLabel: string | null = null;
    const firstOfMonth = weekDays.find((slot) => slot !== null && slot.date.endsWith('-01'));
    const anchorDay = firstOfMonth ?? (weekIndex === 0 ? weekDays.find((slot) => slot !== null) : undefined);

    if (anchorDay) {
      const monthKey = anchorDay.date.slice(0, 7);
      const monthNumber = Number(anchorDay.date.slice(5, 7));
      if (
        monthKey !== lastLabeledMonthKey &&
        Number.isInteger(monthNumber) &&
        monthNumber >= 1 &&
        monthNumber <= 12
      ) {
        monthLabel = PT_BR_MONTH_HEADERS[monthNumber - 1] ?? null;
        lastLabeledMonthKey = monthKey;
      }
    }

    weeks.push({
      weekIndex,
      monthLabel,
      days: weekDays,
    });
  }

  return weeks;
}

export function getHeatmapIntensityColor(intensityLevel: number, isDark: boolean): string {
  const safeLevel = Number.isFinite(intensityLevel)
    ? Math.max(0, Math.min(4, Math.round(intensityLevel)))
    : 0;
  const scale = isDark ? HEATMAP_DARK_COLORS : HEATMAP_LIGHT_COLORS;
  return scale[safeLevel] ?? scale[0];
}

export function formatHoursCompact(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) {
    return '0 h';
  }
  const rounded = Math.round(hours * 10) / 10;
  if (Number.isInteger(rounded)) {
    return `${rounded} h`;
  }
  return `${rounded.toFixed(1).replace('.', ',')} h`;
}

export function formatPtBrDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return isoDate;
  }

  const monthLabel = PT_BR_MONTHS_SHORT[month - 1];
  return `${day} de ${monthLabel}. de ${year}`;
}

export function formatSessionsLabel(sessionsCount: number): string {
  const safeCount = Number.isFinite(sessionsCount) && sessionsCount > 0
    ? Math.trunc(sessionsCount)
    : 0;
  if (safeCount === 0) {
    return 'Nenhuma sessão registrada';
  }
  return safeCount === 1 ? '1 sessão' : `${safeCount} sessões`;
}

export function buildSubjectChartSegments(
  subjects: SubjectDistribution[],
  radius: number,
): SubjectChartSegment[] {
  if (!Array.isArray(subjects) || subjects.length === 0 || !Number.isFinite(radius) || radius <= 0) {
    return [];
  }

  const normalized = subjects.map((item) => ({
    subject: item.subject,
    totalMinutes: Number.isFinite(item.totalMinutes) && item.totalMinutes > 0 ? item.totalMinutes : 0,
    totalHours: Number.isFinite(item.totalHours) && item.totalHours > 0 ? item.totalHours : 0,
    sessionsCount:
      Number.isFinite(item.sessionsCount) && item.sessionsCount > 0
        ? Math.trunc(item.sessionsCount)
        : 0,
    percentage: Number.isFinite(item.percentage) && item.percentage > 0 ? item.percentage : 0,
  }));

  const totalPercentage = normalized.reduce((acc, item) => acc + item.percentage, 0);
  if (!Number.isFinite(totalPercentage) || totalPercentage <= 0) {
    return [];
  }

  const denominator = totalPercentage > 100 ? totalPercentage : 100;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  return normalized.map((item, index) => {
    const ratio = item.percentage / denominator;
    const segmentLength = ratio * circumference;
    const strokeDasharray = `${segmentLength.toFixed(2)} ${circumference.toFixed(2)}`;
    const strokeDashoffset = Number((-cumulativeOffset).toFixed(2));
    cumulativeOffset += segmentLength;

    return {
      ...item,
      color: SUBJECT_CHART_PALETTE[index % SUBJECT_CHART_PALETTE.length],
      strokeDasharray,
      strokeDashoffset,
    };
  });
}
