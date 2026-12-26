import { describe, expect, it } from 'vitest';
import {
  calculateLevelProgress,
  formatPoints,
  formatRelativeTime,
  formatStreak,
  formatStudyDuration,
  formatXp,
} from '../utils/formatters';

describe('formatters', () => {
  describe('formatStreak', () => {
    it('formats zero, singular, and plural streak counts', () => {
      expect(formatStreak(0)).toBe('0 dias');
      expect(formatStreak(1)).toBe('1 dia');
      expect(formatStreak(5)).toBe('5 dias');
      expect(formatStreak(30)).toBe('30 dias');
    });

    it('clamps negative, NaN, and non-finite values to 0 dias', () => {
      expect(formatStreak(-3)).toBe('0 dias');
      expect(formatStreak(Number.NaN)).toBe('0 dias');
      expect(formatStreak(Number.POSITIVE_INFINITY)).toBe('0 dias');
      expect(formatStreak(Number.NEGATIVE_INFINITY)).toBe('0 dias');
    });

    it('truncates fractional streak counts', () => {
      expect(formatStreak(0.9)).toBe('0 dias');
      expect(formatStreak(1.9)).toBe('1 dia');
      expect(formatStreak(5.7)).toBe('5 dias');
    });
  });

  describe('formatPoints', () => {
    it('formats integers with deterministic dot thousands separator', () => {
      expect(formatPoints(0)).toBe('0 pts');
      expect(formatPoints(999)).toBe('999 pts');
      expect(formatPoints(1250)).toBe('1.250 pts');
      expect(formatPoints(1000000)).toBe('1.000.000 pts');
      expect(formatPoints(-10)).toBe('-10 pts');
      expect(formatPoints(-1250)).toBe('-1.250 pts');
      expect(formatPoints(1250.9)).toBe('1.250 pts');
      expect(formatPoints(-1250.9)).toBe('-1.250 pts');
      expect(formatPoints(Number.NaN)).toBe('0 pts');
      expect(formatPoints(Number.POSITIVE_INFINITY)).toBe('0 pts');
      expect(formatPoints(Number.NEGATIVE_INFINITY)).toBe('0 pts');
    });
  });

  describe('formatXp', () => {
    it('formats XP with dot thousands separator', () => {
      expect(formatXp(0)).toBe('0 XP');
      expect(formatXp(1250)).toBe('1.250 XP');
      expect(formatXp(-50)).toBe('-50 XP');
      expect(formatXp(1999.9)).toBe('1.999 XP');
      expect(formatXp(Number.NaN)).toBe('0 XP');
      expect(formatXp(Number.POSITIVE_INFINITY)).toBe('0 XP');
      expect(formatXp(Number.NEGATIVE_INFINITY)).toBe('0 XP');
    });
  });

  describe('calculateLevelProgress', () => {
    it('calculates percentage and clamps to 0..100', () => {
      expect(calculateLevelProgress(0, 100)).toBe(0);
      expect(calculateLevelProgress(50, 200)).toBe(25);
      expect(calculateLevelProgress(1, 3)).toBe(33);
      expect(calculateLevelProgress(1.5, 4)).toBe(38);
      expect(calculateLevelProgress(250, 100)).toBe(100);
      expect(calculateLevelProgress(-10, 100)).toBe(0);
      expect(calculateLevelProgress(50, 0)).toBe(0);
      expect(calculateLevelProgress(50, -100)).toBe(0);
      expect(calculateLevelProgress(Number.NaN, 100)).toBe(0);
      expect(calculateLevelProgress(Number.POSITIVE_INFINITY, 100)).toBe(0);
      expect(calculateLevelProgress(50, Number.POSITIVE_INFINITY)).toBe(0);
      expect(calculateLevelProgress(Number.NEGATIVE_INFINITY, 100)).toBe(0);
      expect(calculateLevelProgress(50, Number.NEGATIVE_INFINITY)).toBe(0);
    });
  });

  describe('formatStudyDuration', () => {
    it('formats minutes and hours properly', () => {
      expect(formatStudyDuration(0)).toBe('0 min');
      expect(formatStudyDuration(-15)).toBe('0 min');
      expect(formatStudyDuration(Number.NaN)).toBe('0 min');
      expect(formatStudyDuration(Number.POSITIVE_INFINITY)).toBe('0 min');
      expect(formatStudyDuration(Number.NEGATIVE_INFINITY)).toBe('0 min');
      expect(formatStudyDuration(44.4)).toBe('44 min');
      expect(formatStudyDuration(44.6)).toBe('45 min');
      expect(formatStudyDuration(59.6)).toBe('1h');
      expect(formatStudyDuration(45)).toBe('45 min');
      expect(formatStudyDuration(60)).toBe('1h');
      expect(formatStudyDuration(90)).toBe('1h 30min');
      expect(formatStudyDuration(125)).toBe('2h 5min');
    });
  });

  describe('formatRelativeTime', () => {
    const now = new Date('2026-06-15T12:00:00.000Z');

    it('returns agora for less than 60 seconds or future timestamps', () => {
      expect(formatRelativeTime('2026-06-15T11:59:30.000Z', now)).toBe('agora');
      expect(formatRelativeTime('2026-06-15T11:59:01.000Z', now)).toBe('agora'); // 59s
      expect(formatRelativeTime('2026-06-15T12:05:00.000Z', now)).toBe('agora');
    });

    it('handles exact unit boundaries (60s, 59m, 60m, 23h, 24h, 30d)', () => {
      const ref = new Date(2026, 5, 15, 12, 0, 0);
      expect(formatRelativeTime(new Date(ref.getTime() - 59 * 1000), ref)).toBe('agora');
      expect(formatRelativeTime(new Date(ref.getTime() - 60 * 1000), ref)).toBe('1 min');
      expect(formatRelativeTime(new Date(ref.getTime() - 59 * 60 * 1000), ref)).toBe('59 min');
      expect(formatRelativeTime(new Date(ref.getTime() - 60 * 60 * 1000), ref)).toBe('1 h');
      expect(formatRelativeTime(new Date(ref.getTime() - 23 * 60 * 60 * 1000), ref)).toBe('23 h');
      expect(formatRelativeTime(new Date(ref.getTime() - 24 * 60 * 60 * 1000), ref)).toBe('1 d');
      expect(formatRelativeTime(new Date(ref.getTime() - 30 * 24 * 60 * 60 * 1000), ref)).toBe(
        '16/05/2026'
      );
    });

    it('returns minutes, hours, and days', () => {
      expect(formatRelativeTime('2026-06-15T11:55:00.000Z', now)).toBe('5 min');
      expect(formatRelativeTime('2026-06-15T10:00:00.000Z', now)).toBe('2 h');
      expect(formatRelativeTime('2026-06-12T12:00:00.000Z', now)).toBe('3 d');
      expect(formatRelativeTime('2026-05-17T12:00:00.000Z', now)).toBe('29 d');
    });

    it('returns DD/MM/YYYY for dates 30 or more days ago', () => {
      const older = new Date(2026, 0, 5, 12, 0, 0);
      const ref = new Date(2026, 5, 15, 12, 0, 0);
      expect(formatRelativeTime(older, ref)).toBe('05/01/2026');
    });

    it('returns empty string for invalid dates or invalid now', () => {
      expect(formatRelativeTime('not-a-date', now)).toBe('');
      expect(formatRelativeTime(new Date('invalid'), now)).toBe('');
      expect(formatRelativeTime('2026-06-15T11:55:00.000Z', new Date('invalid'))).toBe('');
    });
  });
});
