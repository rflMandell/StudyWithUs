export interface StudySummary {
  windowDays: number;
  totalMinutes: number;
  totalHours: number;
  totalSessions: number;
  activeDays: number;
  dailyAverageMinutes: number;
  dailyAverageHours: number;
  consistencyPercent: number;
  hoursToday: number;
  hoursThisWeek: number;
  hoursThisMonth: number;
}

export interface StudyHeatmapDay {
  date: string;
  minutes: number;
  sessionsCount: number;
  intensityLevel: number;
}

export interface SubjectDistribution {
  subject: string;
  totalMinutes: number;
  totalHours: number;
  sessionsCount: number;
  percentage: number;
}
