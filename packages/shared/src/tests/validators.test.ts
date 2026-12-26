import { describe, expect, it } from 'vitest';
import {
  isValidEmail,
  validateCheckinCaption,
  validateCommunityName,
  validateEmail,
  validateName,
  validatePassword,
  validateStudyDurationMinutes,
  validateTotpCode,
  validateUsername,
} from '../utils/validators';

describe('validators', () => {
  describe('isValidEmail / validateEmail', () => {
    it('accepts valid emails', () => {
      expect(isValidEmail('user@example.com')).toBe(true);
      expect(isValidEmail('  student.name+tag@university.edu.br  ')).toBe(true);
      expect(validateEmail('user@example.com')).toEqual({ valid: true });
    });

    it('rejects invalid emails', () => {
      expect(isValidEmail('')).toBe(false);
      expect(isValidEmail('plain')).toBe(false);
      expect(isValidEmail('missing@tld')).toBe(false);
      expect(isValidEmail('a@b.c')).toBe(false);
      expect(isValidEmail(`${'a'.repeat(250)}@example.com`)).toBe(false);
      expect(validateEmail('').valid).toBe(false);
      expect(validateEmail('   ').valid).toBe(false);
      expect(validateEmail('not-an-email').valid).toBe(false);
    });

    it('enforces exact 254 vs 255 char boundary and rejects non-string runtime inputs', () => {
      // '@example.com' is 12 chars -> 242 + 12 = 254 (valid), 243 + 12 = 255 (invalid)
      expect(isValidEmail(`${'a'.repeat(242)}@example.com`)).toBe(true);
      expect(isValidEmail(`${'a'.repeat(243)}@example.com`)).toBe(false);

      expect(isValidEmail(null as unknown as string)).toBe(false);
      expect(isValidEmail(undefined as unknown as string)).toBe(false);
      expect(isValidEmail(123 as unknown as string)).toBe(false);
      expect(validateEmail(null as unknown as string).valid).toBe(false);
      expect(validateEmail(undefined as unknown as string).valid).toBe(false);
      // Note: validateEmail currently lacks a `typeof email !== 'string'` guard (throws TypeError for numbers) — reported to caller.
    });
  });

  describe('validateUsername', () => {
    it('accepts valid usernames including boundaries', () => {
      expect(validateUsername('abc')).toEqual({ valid: true });
      expect(validateUsername('a'.repeat(30))).toEqual({ valid: true });
      expect(validateUsername('rafa_el.123-dev')).toEqual({ valid: true });
      expect(validateUsername('ana.maria.silva')).toEqual({ valid: true });
    });

    it('rejects invalid usernames', () => {
      expect(validateUsername('ab').valid).toBe(false);
      expect(validateUsername('a'.repeat(31)).valid).toBe(false);
      expect(validateUsername('.leading').valid).toBe(false);
      expect(validateUsername('trailing.').valid).toBe(false);
      expect(validateUsername('double..dot').valid).toBe(false);
      expect(validateUsername('has space').valid).toBe(false);
      expect(validateUsername('bad@char').valid).toBe(false);
      expect(validateUsername(null as unknown as string).valid).toBe(false);
      expect(validateUsername(undefined as unknown as string).valid).toBe(false);
      expect(validateUsername(42 as unknown as string).valid).toBe(false);
    });
  });

  describe('validatePassword', () => {
    it('accepts valid passwords including boundaries', () => {
      expect(validatePassword('abcdefg1')).toEqual({ valid: true });
      expect(validatePassword(`${'a'.repeat(127)}9`)).toEqual({ valid: true });
    });

    it('rejects invalid passwords', () => {
      expect(validatePassword('').valid).toBe(false);
      expect(validatePassword('abc1234').valid).toBe(false);
      expect(validatePassword(`${'a'.repeat(128)}9`).valid).toBe(false);
      expect(validatePassword('onlyletters').valid).toBe(false);
      expect(validatePassword('12345678').valid).toBe(false);
      expect(validatePassword(null as unknown as string).valid).toBe(false);
      expect(validatePassword(undefined as unknown as string).valid).toBe(false);
      expect(validatePassword(12345678 as unknown as string).valid).toBe(false);
    });
  });

  describe('validateCheckinCaption', () => {
    it('accepts empty and in-limit captions', () => {
      expect(validateCheckinCaption('')).toEqual({ valid: true });
      expect(validateCheckinCaption('a'.repeat(1000))).toEqual({ valid: true });
      expect(validateCheckinCaption('a'.repeat(50), 50)).toEqual({ valid: true });
      expect(validateCheckinCaption(`   ${'a'.repeat(1000)}   `)).toEqual({ valid: true });
      expect(validateCheckinCaption(`  ${'a'.repeat(5)}  `, 5)).toEqual({ valid: true });
    });

    it('rejects captions exceeding maxLength', () => {
      expect(validateCheckinCaption('a'.repeat(1001)).valid).toBe(false);
      expect(validateCheckinCaption('hello world', 5).valid).toBe(false);
      expect(validateCheckinCaption(null as unknown as string).valid).toBe(false);
      expect(validateCheckinCaption(undefined as unknown as string).valid).toBe(false);
      expect(validateCheckinCaption(999 as unknown as string).valid).toBe(false);
    });
  });

  describe('validateCommunityName', () => {
    it('accepts valid names including boundaries', () => {
      expect(validateCommunityName('USP')).toEqual({ valid: true });
      expect(validateCommunityName('a'.repeat(80))).toEqual({ valid: true });
    });

    it('rejects names shorter than 3 or longer than 80 trimmed chars', () => {
      expect(validateCommunityName('  ab  ').valid).toBe(false);
      expect(validateCommunityName('').valid).toBe(false);
      expect(validateCommunityName('a'.repeat(81)).valid).toBe(false);
      expect(validateCommunityName(null as unknown as string).valid).toBe(false);
      expect(validateCommunityName(undefined as unknown as string).valid).toBe(false);
      expect(validateCommunityName(123 as unknown as string).valid).toBe(false);
    });
  });

  describe('validateStudyDurationMinutes', () => {
    it('accepts durations between 1 and 1440', () => {
      expect(validateStudyDurationMinutes(1)).toEqual({ valid: true });
      expect(validateStudyDurationMinutes(1.5)).toEqual({ valid: true });
      expect(validateStudyDurationMinutes(45)).toEqual({ valid: true });
      expect(validateStudyDurationMinutes(1440)).toEqual({ valid: true });
    });

    it('rejects invalid durations', () => {
      expect(validateStudyDurationMinutes(0).valid).toBe(false);
      expect(validateStudyDurationMinutes(0.9).valid).toBe(false);
      expect(validateStudyDurationMinutes(1440.1).valid).toBe(false);
      expect(validateStudyDurationMinutes(-10).valid).toBe(false);
      expect(validateStudyDurationMinutes(1441).valid).toBe(false);
      expect(validateStudyDurationMinutes(Number.NaN).valid).toBe(false);
      expect(validateStudyDurationMinutes(Number.POSITIVE_INFINITY).valid).toBe(false);
      expect(validateStudyDurationMinutes(Number.NEGATIVE_INFINITY).valid).toBe(false);
      expect(validateStudyDurationMinutes('45' as unknown as number).valid).toBe(false);
      expect(validateStudyDurationMinutes(null as unknown as number).valid).toBe(false);
    });
  });

  describe('validateName', () => {
    it('accepts valid names including boundaries', () => {
      expect(validateName('An')).toEqual({ valid: true });
      expect(validateName('Ana Maria Silva')).toEqual({ valid: true });
      expect(validateName('a'.repeat(100))).toEqual({ valid: true });
    });

    it('rejects empty, too short, or too long names', () => {
      expect(validateName('').valid).toBe(false);
      expect(validateName('   ').valid).toBe(false);
      expect(validateName('A').valid).toBe(false);
      expect(validateName('a'.repeat(101)).valid).toBe(false);
      expect(validateName(null as unknown as string).valid).toBe(false);
      expect(validateName(undefined as unknown as string).valid).toBe(false);
      expect(validateName(123 as unknown as string).valid).toBe(false);
    });
  });

  describe('validateTotpCode', () => {
    it('accepts exactly 6 numeric digits with optional whitespace', () => {
      expect(validateTotpCode('123456')).toEqual({ valid: true });
      expect(validateTotpCode(' 123 456 ')).toEqual({ valid: true });
    });

    it('rejects empty, short, long, or non-numeric codes', () => {
      expect(validateTotpCode('').valid).toBe(false);
      expect(validateTotpCode('   ').valid).toBe(false);
      expect(validateTotpCode('12345').valid).toBe(false);
      expect(validateTotpCode('1234567').valid).toBe(false);
      expect(validateTotpCode('12a456').valid).toBe(false);
      expect(validateTotpCode(null as unknown as string).valid).toBe(false);
      expect(validateTotpCode(undefined as unknown as string).valid).toBe(false);
      expect(validateTotpCode(123456 as unknown as string).valid).toBe(false);
    });
  });
});
