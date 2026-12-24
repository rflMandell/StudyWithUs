import { describe, expect, it, vi } from 'vitest';
import { generateTraceId, isValidTraceId, resolveTraceId } from '../utils/trace';

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('trace utilities', () => {
  describe('isValidTraceId', () => {
    it('accepts valid trace IDs', () => {
      expect(isValidTraceId('abc-123_XYZ.45:6')).toBe(true);
      expect(isValidTraceId('  valid-id  ')).toBe(true);
      expect(isValidTraceId('a'.repeat(128))).toBe(true);
    });

    it('rejects invalid trace IDs', () => {
      expect(isValidTraceId('')).toBe(false);
      expect(isValidTraceId('   ')).toBe(false);
      expect(isValidTraceId('a'.repeat(129))).toBe(false);
      expect(isValidTraceId('has space')).toBe(false);
      expect(isValidTraceId('bad/char')).toBe(false);
      expect(isValidTraceId('bad<script>')).toBe(false);
      expect(isValidTraceId(null)).toBe(false);
      expect(isValidTraceId(undefined)).toBe(false);
      expect(isValidTraceId(12345)).toBe(false);
    });
  });

  describe('generateTraceId', () => {
    it('generates a UUID v4 trace ID', () => {
      expect(generateTraceId()).toMatch(UUID_V4_REGEX);
    });
  });

  describe('resolveTraceId', () => {
    it('returns trimmed existing trace ID when valid', () => {
      const generator = vi.fn(() => 'generated-id');
      expect(resolveTraceId('  req-trace-001  ', generator)).toBe('req-trace-001');
      expect(generator).not.toHaveBeenCalled();
    });

    it('generates a new trace ID when existing value is missing or invalid', () => {
      const generator = vi.fn(() => 'generated-id');
      expect(resolveTraceId(undefined, generator)).toBe('generated-id');
      expect(resolveTraceId('', generator)).toBe('generated-id');
      expect(resolveTraceId('invalid id!', generator)).toBe('generated-id');
      expect(resolveTraceId(42, generator)).toBe('generated-id');
      expect(generator).toHaveBeenCalledTimes(4);
    });

    it('uses default generator when none is supplied', () => {
      expect(resolveTraceId(null)).toMatch(UUID_V4_REGEX);
    });
  });
});
