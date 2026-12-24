export interface ValidationResult {
  valid: boolean;
  error?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/;
const LETTER_PATTERN = /[a-zA-Z]/;
const NUMBER_PATTERN = /\d/;
const TOTP_PATTERN = /^\d{6}$/;

export function isValidEmail(email: string): boolean {
  if (typeof email !== 'string') {
    return false;
  }
  const trimmed = email.trim();
  if (trimmed.length === 0 || trimmed.length > 254) {
    return false;
  }
  return EMAIL_PATTERN.test(trimmed);
}

export function validateEmail(email: string): ValidationResult {
  if (!email || !email.trim()) {
    return { valid: false, error: 'E-mail é obrigatório.' };
  }
  if (!isValidEmail(email)) {
    return { valid: false, error: 'Informe um e-mail válido.' };
  }
  return { valid: true };
}

export function validateUsername(username: string): ValidationResult {
  if (typeof username !== 'string') {
    return { valid: false, error: 'Nome de usuário inválido.' };
  }
  const trimmed = username.trim();
  if (trimmed.length < 3 || trimmed.length > 30) {
    return { valid: false, error: 'O nome de usuário deve ter entre 3 e 30 caracteres.' };
  }
  if (!USERNAME_PATTERN.test(trimmed)) {
    return {
      valid: false,
      error: 'O nome de usuário pode conter apenas letras, números, ponto, hífen e sublinhado.',
    };
  }
  if (trimmed.startsWith('.') || trimmed.endsWith('.')) {
    return { valid: false, error: 'O nome de usuário não pode começar ou terminar com ponto.' };
  }
  if (trimmed.includes('..')) {
    return { valid: false, error: 'O nome de usuário não pode conter pontos consecutivos.' };
  }
  return { valid: true };
}

export function validatePassword(password: string): ValidationResult {
  if (typeof password !== 'string' || password.length === 0) {
    return { valid: false, error: 'A senha é obrigatória.' };
  }
  if (password.length < 8) {
    return { valid: false, error: 'A senha deve ter pelo menos 8 caracteres.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'A senha deve ter no máximo 128 caracteres.' };
  }
  if (!LETTER_PATTERN.test(password) || !NUMBER_PATTERN.test(password)) {
    return { valid: false, error: 'A senha deve conter pelo menos uma letra e um número.' };
  }
  return { valid: true };
}

export function validateCheckinCaption(caption: string, maxLength = 1000): ValidationResult {
  if (typeof caption !== 'string') {
    return { valid: false, error: 'A legenda deve ser um texto válido.' };
  }
  if (caption.trim().length > maxLength) {
    return { valid: false, error: `A legenda deve ter no máximo ${maxLength} caracteres.` };
  }
  return { valid: true };
}

export function validateCommunityName(name: string): ValidationResult {
  if (typeof name !== 'string') {
    return { valid: false, error: 'O nome da comunidade é obrigatório.' };
  }
  const trimmed = name.trim();
  if (trimmed.length < 3 || trimmed.length > 80) {
    return { valid: false, error: 'O nome da comunidade deve ter entre 3 e 80 caracteres.' };
  }
  return { valid: true };
}

export function validateStudyDurationMinutes(minutes: number): ValidationResult {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes)) {
    return { valid: false, error: 'Informe uma duração de estudo válida.' };
  }
  if (minutes < 1 || minutes > 1440) {
    return { valid: false, error: 'A duração de estudo deve estar entre 1 e 1440 minutos.' };
  }
  return { valid: true };
}

export function validateName(name: string): ValidationResult {
  if (typeof name !== 'string' || !name.trim()) {
    return { valid: false, error: 'O nome é obrigatório.' };
  }
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 100) {
    return { valid: false, error: 'O nome deve ter entre 2 e 100 caracteres.' };
  }
  return { valid: true };
}

export function validateTotpCode(code: string): ValidationResult {
  if (typeof code !== 'string' || !code.trim()) {
    return { valid: false, error: 'Informe o código de 6 dígitos.' };
  }
  const normalized = code.replace(/\s+/g, '');
  if (!TOTP_PATTERN.test(normalized)) {
    return { valid: false, error: 'O código 2FA deve conter exatamente 6 dígitos numéricos.' };
  }
  return { valid: true };
}
