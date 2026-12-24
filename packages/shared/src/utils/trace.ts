import { generateUUID } from './uuid';

const TRACE_ID_MAX_LENGTH = 128;
const TRACE_ID_PATTERN = /^[a-zA-Z0-9._:-]+$/;

export function isValidTraceId(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > TRACE_ID_MAX_LENGTH) {
    return false;
  }
  return TRACE_ID_PATTERN.test(trimmed);
}

export function generateTraceId(): string {
  return generateUUID();
}

export function resolveTraceId(existing?: unknown, generator: () => string = generateTraceId): string {
  if (typeof existing === 'string') {
    const trimmed = existing.trim();
    if (isValidTraceId(trimmed)) {
      return trimmed;
    }
  }
  return generator();
}
