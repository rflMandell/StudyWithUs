import React from 'react';
import { fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { API_ENDPOINTS } from '@studywithus/shared/api';
import type {
  StudyHeatmapDay,
  StudySummary,
  SubjectDistribution,
} from '@studywithus/shared/types';

import { api } from '@/services/api';
import * as analyticsService from '@/services/analyticsService';
import {
  SUBJECT_CHART_PALETTE,
  buildHeatmapGrid,
  buildSubjectChartSegments,
  formatHoursCompact,
  formatPtBrDate,
  getHeatmapIntensityColor,
} from '@/services/analyticsService';
import { ThemeProvider } from '@/theme';

import AnalyticsScreen from '../../app/analytics';

jest.mock('react-native-svg', () => {
  const ReactActual = require('react') as typeof import('react');
  const { Text: RNText, View: RNView } = require('react-native') as typeof import('react-native');

  const createSvgComponent =
    (displayName: string) =>
    ({ children, ...rest }: Record<string, unknown> & { children?: React.ReactNode }) =>
      ReactActual.createElement(
        RNView,
        { ...rest, 'data-svg': displayName } as never,
        children,
      );

  const createSvgTextComponent =
    (displayName: string) =>
    ({ children, ...rest }: Record<string, unknown> & { children?: React.ReactNode }) =>
      ReactActual.createElement(
        RNText,
        { ...rest, 'data-svg': displayName } as never,
        children,
      );

  const Svg = createSvgComponent('Svg');

  return {
    __esModule: true,
    default: Svg,
    Svg,
    G: createSvgComponent('G'),
    Rect: createSvgComponent('Rect'),
    Circle: createSvgComponent('Circle'),
    Ellipse: createSvgComponent('Ellipse'),
    Path: createSvgComponent('Path'),
    Polygon: createSvgComponent('Polygon'),
    Polyline: createSvgComponent('Polyline'),
    Line: createSvgComponent('Line'),
    Defs: createSvgComponent('Defs'),
    LinearGradient: createSvgComponent('LinearGradient'),
    Stop: createSvgComponent('Stop'),
    Text: createSvgTextComponent('Text'),
    TSpan: createSvgTextComponent('TSpan'),
  };
});

jest.mock('@/services/api', () => ({
  api: {
    get: jest.fn(),
  },
}));

const mockedApiGet = jest.mocked(api.get);
const mockedUseRouter = jest.mocked(useRouter);

const CURRENT_YEAR = new Date().getUTCFullYear();

const MOCK_SUMMARY_30: StudySummary = {
  windowDays: 30,
  totalMinutes: 1230,
  totalHours: 20.5,
  totalSessions: 14,
  activeDays: 12,
  dailyAverageMinutes: 41,
  dailyAverageHours: 0.7,
  consistencyPercent: 40,
  hoursToday: 1.5,
  hoursThisWeek: 6,
  hoursThisMonth: 20.5,
};

const MOCK_SUMMARY_90: StudySummary = {
  windowDays: 90,
  totalMinutes: 3600,
  totalHours: 60,
  totalSessions: 42,
  activeDays: 38,
  dailyAverageMinutes: 40,
  dailyAverageHours: 0.7,
  consistencyPercent: 42,
  hoursToday: 1.5,
  hoursThisWeek: 6,
  hoursThisMonth: 20.5,
};

const MOCK_HEATMAP_DAYS: StudyHeatmapDay[] = [
  {
    date: `${CURRENT_YEAR}-01-10`,
    minutes: 95,
    sessionsCount: 2,
    intensityLevel: 3,
  },
  {
    date: `${CURRENT_YEAR}-01-11`,
    minutes: 30,
    sessionsCount: 1,
    intensityLevel: 1,
  },
];

const MOCK_SUBJECTS: SubjectDistribution[] = [
  {
    subject: 'Cálculo I',
    totalMinutes: 720,
    totalHours: 12,
    sessionsCount: 8,
    percentage: 60,
  },
  {
    subject: 'Algoritmos',
    totalMinutes: 480,
    totalHours: 8,
    sessionsCount: 6,
    percentage: 40,
  },
];

function renderAnalyticsScreen() {
  return render(
    <SafeAreaProvider>
      <ThemeProvider initialMode="light">
        <AnalyticsScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('analyticsService pure helpers & API calls', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls the expected analytics endpoints and params', async () => {
    mockedApiGet
      .mockResolvedValueOnce({ data: MOCK_SUMMARY_30 } as never)
      .mockResolvedValueOnce({ data: MOCK_HEATMAP_DAYS } as never)
      .mockResolvedValueOnce({ data: MOCK_HEATMAP_DAYS } as never)
      .mockResolvedValueOnce({ data: MOCK_SUBJECTS } as never);

    await analyticsService.getStudySummary(30);
    expect(mockedApiGet).toHaveBeenLastCalledWith(
      API_ENDPOINTS.ANALYTICS.STUDY_SUMMARY,
      { params: { days: 30 } },
    );

    await analyticsService.getStudyHeatmap();
    expect(mockedApiGet).toHaveBeenLastCalledWith(
      API_ENDPOINTS.ANALYTICS.HEATMAP,
      undefined,
    );

    await analyticsService.getStudyHeatmap(2026);
    expect(mockedApiGet).toHaveBeenLastCalledWith(
      API_ENDPOINTS.ANALYTICS.HEATMAP,
      { params: { year: 2026 } },
    );

    await analyticsService.getSubjectDistribution();
    expect(mockedApiGet).toHaveBeenLastCalledWith(API_ENDPOINTS.ANALYTICS.SUBJECTS);
  });

  it('buildHeatmapGrid builds explicit year matrix with padding nulls and missing days filled as level 0', () => {
    const sampleDay: StudyHeatmapDay = {
      date: '2026-03-15',
      minutes: 120,
      sessionsCount: 2,
      intensityLevel: 4,
    };

    const weeks = buildHeatmapGrid([sampleDay], 2026);
    expect(weeks.length).toBeGreaterThanOrEqual(52);
    expect(weeks.every((week) => week.days.length === 7)).toBe(true);

    // 2026-01-01 is Thursday (UTCDay 4), so first 4 slots are null
    expect(weeks[0]?.days.slice(0, 4)).toEqual([null, null, null, null]);
    expect(weeks[0]?.days[4]?.date).toBe('2026-01-01');
    expect(weeks[0]?.days[4]?.intensityLevel).toBe(0);
    expect(weeks[0]?.days[4]?.minutes).toBe(0);

    const allDays = weeks
      .flatMap((week) => week.days)
      .filter((slot): slot is StudyHeatmapDay => slot !== null);

    expect(allDays).toHaveLength(365);
    expect(allDays[0]?.date).toBe('2026-01-01');
    expect(allDays[allDays.length - 1]?.date).toBe('2026-12-31');

    const populated = allDays.find((day) => day.date === '2026-03-15');
    expect(populated).toEqual(sampleDay);

    const monthLabels = weeks
      .map((week) => week.monthLabel)
      .filter((label): label is string => label !== null);
    expect(monthLabels).toContain('Jan');
    expect(monthLabels).toContain('Dez');
  });

  it('buildHeatmapGrid builds rolling 365-day window ending at referenceDate', () => {
    const refDate = new Date('2026-12-25T15:30:00.000Z');
    const weeks = buildHeatmapGrid(
      [{ date: '2026-12-25', minutes: 45, sessionsCount: 1, intensityLevel: 2 }],
      undefined,
      refDate,
    );

    const allDays = weeks
      .flatMap((week) => week.days)
      .filter((slot): slot is StudyHeatmapDay => slot !== null);

    expect(allDays).toHaveLength(365);
    expect(allDays[0]?.date).toBe('2025-12-26');
    expect(allDays[allDays.length - 1]).toEqual({
      date: '2026-12-25',
      minutes: 45,
      sessionsCount: 1,
      intensityLevel: 2,
    });
    expect(allDays[0]?.intensityLevel).toBe(0);
  });

  it('getHeatmapIntensityColor returns distinct light and dark colors and clamps safely', () => {
    const lightLevels = [0, 1, 2, 3, 4].map((level) => getHeatmapIntensityColor(level, false));
    const darkLevels = [0, 1, 2, 3, 4].map((level) => getHeatmapIntensityColor(level, true));

    expect(new Set(lightLevels).size).toBe(5);
    expect(new Set(darkLevels).size).toBe(5);
    expect(lightLevels[0]).not.toBe(darkLevels[0]);
    expect(getHeatmapIntensityColor(-5, false)).toBe(lightLevels[0]);
    expect(getHeatmapIntensityColor(99, true)).toBe(darkLevels[4]);
    expect(getHeatmapIntensityColor(Number.NaN, false)).toBe(lightLevels[0]);
  });

  it('formatHoursCompact and formatPtBrDate format PT-BR strings accurately', () => {
    expect(formatHoursCompact(0)).toBe('0 h');
    expect(formatHoursCompact(-3)).toBe('0 h');
    expect(formatHoursCompact(12)).toBe('12 h');
    expect(formatHoursCompact(12.5)).toBe('12,5 h');
    expect(formatPtBrDate('2026-12-25')).toBe('25 de dez. de 2026');
    expect(formatPtBrDate('invalid')).toBe('invalid');
  });

  it('buildSubjectChartSegments computes valid SVG segments and guards empty/zero inputs', () => {
    const radius = 70;
    const segments = buildSubjectChartSegments(MOCK_SUBJECTS, radius);

    expect(segments).toHaveLength(2);
    expect(segments[0]?.color).toBe(SUBJECT_CHART_PALETTE[0]);
    expect(segments[0]?.strokeDashoffset).toBe(0);
    expect(segments[0]?.strokeDasharray).toContain(' ');
    expect(segments[1]?.color).toBe(SUBJECT_CHART_PALETTE[1]);
    expect(segments[1]?.strokeDashoffset).toBeLessThan(0);

    const circumference = 2 * Math.PI * radius;
    const firstDash = Number(segments[0]?.strokeDasharray.split(' ')[0]);
    expect(firstDash).toBeCloseTo(circumference * 0.6, 1);

    expect(buildSubjectChartSegments([], radius)).toEqual([]);
    expect(
      buildSubjectChartSegments(
        [
          { subject: 'Zero', totalMinutes: 0, totalHours: 0, sessionsCount: 0, percentage: 0 },
          {
            subject: 'Invalid',
            totalMinutes: 0,
            totalHours: 0,
            sessionsCount: 0,
            percentage: Number.NaN,
          },
        ],
        radius,
      ),
    ).toEqual([]);
    expect(buildSubjectChartSegments(MOCK_SUBJECTS, 0)).toEqual([]);
  });
});

describe('AnalyticsScreen', () => {
  const mockBack = jest.fn();
  const mockReplace = jest.fn();
  const mockCanGoBack = jest.fn(() => true);

  let summarySpy: jest.SpyInstance;
  let heatmapSpy: jest.SpyInstance;
  let subjectsSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockCanGoBack.mockReturnValue(true);
    mockedUseRouter.mockReturnValue({
      push: jest.fn(),
      replace: mockReplace,
      back: mockBack,
      canGoBack: mockCanGoBack,
      setParams: jest.fn(),
    } as unknown as ReturnType<typeof useRouter>);

    summarySpy = jest
      .spyOn(analyticsService, 'getStudySummary')
      .mockResolvedValue(MOCK_SUMMARY_30);
    heatmapSpy = jest
      .spyOn(analyticsService, 'getStudyHeatmap')
      .mockResolvedValue(MOCK_HEATMAP_DAYS);
    subjectsSpy = jest
      .spyOn(analyticsService, 'getSubjectDistribution')
      .mockResolvedValue(MOCK_SUBJECTS);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('loads all 3 datasets, renders summary KPIs and comparative strip, and switches window', async () => {
    const { getByTestId, getByText } = renderAnalyticsScreen();

    await waitFor(() => {
      expect(summarySpy).toHaveBeenCalledWith(30);
      expect(heatmapSpy).toHaveBeenCalledWith(undefined);
      expect(subjectsSpy).toHaveBeenCalledTimes(1);
      expect(getByText('Analytics de Estudo')).toBeTruthy();
      expect(getByTestId('kpi-total-time')).toBeTruthy();
      expect(within(getByTestId('kpi-total-time')).getByText('20,5 h')).toBeTruthy();
      expect(within(getByTestId('kpi-sessions')).getByText('14')).toBeTruthy();
      expect(within(getByTestId('kpi-consistency')).getByText('40%')).toBeTruthy();
      expect(within(getByTestId('kpi-daily-average')).getByText('41 min')).toBeTruthy();
      expect(getByTestId('summary-comparative-strip')).toBeTruthy();
      expect(within(getByTestId('summary-comparative-strip')).getByText('1,5 h')).toBeTruthy();
      expect(within(getByTestId('summary-comparative-strip')).getByText('6 h')).toBeTruthy();
      expect(within(getByTestId('summary-comparative-strip')).getByText('20,5 h')).toBeTruthy();
    });

    summarySpy.mockResolvedValueOnce(MOCK_SUMMARY_90);
    fireEvent.press(getByTestId('summary-window-90'));

    await waitFor(() => {
      expect(summarySpy).toHaveBeenCalledWith(90);
      expect(getByText('60 h')).toBeTruthy();
      expect(getByText('42')).toBeTruthy();
      expect(heatmapSpy).toHaveBeenCalledTimes(1);
      expect(subjectsSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('navigates back or falls back to /(tabs)', async () => {
    const { getByTestId } = renderAnalyticsScreen();

    await waitFor(() => {
      expect(getByTestId('analytics-back-button')).toBeTruthy();
    });

    fireEvent.press(getByTestId('analytics-back-button'));
    expect(mockBack).toHaveBeenCalledTimes(1);

    mockCanGoBack.mockReturnValue(false);
    fireEvent.press(getByTestId('analytics-back-button'));
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
  });

  it('renders heatmap cells, switches year, and shows PT-BR detail panel for populated and empty cells', async () => {
    const { getByTestId, getByText } = renderAnalyticsScreen();

    await waitFor(() => {
      expect(getByTestId(`heatmap-year-${CURRENT_YEAR}`)).toBeTruthy();
    });

    fireEvent.press(getByTestId(`heatmap-year-${CURRENT_YEAR}`));

    await waitFor(() => {
      expect(heatmapSpy).toHaveBeenCalledWith(CURRENT_YEAR);
    });

    const populatedCell = getByTestId(`heatmap-cell-${CURRENT_YEAR}-01-10`);
    fireEvent.press(populatedCell);

    await waitFor(() => {
      expect(getByTestId('heatmap-selected-detail')).toBeTruthy();
      expect(getByText(`10 de jan. de ${CURRENT_YEAR}`)).toBeTruthy();
      expect(getByText('1h 35min')).toBeTruthy();
      expect(getByText('2 sessões')).toBeTruthy();
    });

    const emptyCell = getByTestId(`heatmap-cell-${CURRENT_YEAR}-01-05`);
    fireEvent.press(emptyCell);

    await waitFor(() => {
      expect(getByText(`5 de jan. de ${CURRENT_YEAR}`)).toBeTruthy();
      expect(getByText('0 min')).toBeTruthy();
      expect(getByText('Nenhuma sessão registrada')).toBeTruthy();
    });
  });

  it('renders SVG donut, toggles subject legend selection, and handles empty state', async () => {
    const { getByTestId, getByText, unmount } = renderAnalyticsScreen();

    await waitFor(() => {
      expect(getByTestId('subject-donut-svg')).toBeTruthy();
      expect(getByTestId('subject-donut-center')).toBeTruthy();
      expect(getByText('Total')).toBeTruthy();
      expect(getByTestId('subject-row-0')).toBeTruthy();
    });

    // Select first subject
    fireEvent.press(getByTestId('subject-row-0'));
    await waitFor(() => {
      expect(getByTestId('subject-row-0').props.accessibilityState).toEqual({
        selected: true,
      });
    });

    // Deselect first subject
    fireEvent.press(getByTestId('subject-row-0'));
    await waitFor(() => {
      expect(getByTestId('subject-row-0').props.accessibilityState).toEqual({
        selected: false,
      });
      expect(getByText('Total')).toBeTruthy();
    });

    unmount();

    // Empty state
    subjectsSpy.mockResolvedValueOnce([]);
    const emptyView = renderAnalyticsScreen();

    await waitFor(() => {
      expect(emptyView.getByTestId('subject-distribution-empty')).toBeTruthy();
      expect(emptyView.getByText('Nenhuma matéria registrada ainda')).toBeTruthy();
      expect(emptyView.queryByTestId('subject-donut-svg')).toBeNull();
    });
  });

  it('shows error banner when loading fails and retries successfully', async () => {
    summarySpy.mockRejectedValueOnce(new Error('network error'));
    heatmapSpy.mockRejectedValueOnce(new Error('network error'));
    subjectsSpy.mockRejectedValueOnce(new Error('network error'));

    const { getByTestId, getByText, queryByTestId } = renderAnalyticsScreen();

    await waitFor(() => {
      expect(getByTestId('analytics-error-banner')).toBeTruthy();
      expect(
        getByText('Não foi possível carregar suas análises de estudo. Tente novamente.'),
      ).toBeTruthy();
      expect(getByTestId('analytics-retry-button')).toBeTruthy();
    });

    fireEvent.press(getByTestId('analytics-retry-button'));

    await waitFor(() => {
      expect(summarySpy).toHaveBeenCalledTimes(2);
      expect(heatmapSpy).toHaveBeenCalledTimes(2);
      expect(subjectsSpy).toHaveBeenCalledTimes(2);
      expect(queryByTestId('analytics-error-banner')).toBeNull();
      expect(within(getByTestId('kpi-total-time')).getByText('20,5 h')).toBeTruthy();
    });
  });
});
