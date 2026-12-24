// Авторизация: регистрация, подтверждение email и валидация форм.
// Правила валидации и форматы ввода перенесены из веба:
// carbon-core/utils/authValidation.ts (используются и на сервере в register.post.ts).

import { ApiError, apiRequest } from './api';

export const TERMS_VERSION = '2026-12-20';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// --- Форматирование ввода (carbon-core/utils/authValidation.ts) ---

export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('8')) return `+7${digits.slice(1)}`;
  if (digits.length === 11 && digits.startsWith('7')) return `+${digits}`;
  if (digits.length === 10) return `+7${digits}`;
  return value.trim();
}

export function formatPhoneInput(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (!digits) return '';

  if (digits.startsWith('8')) digits = `7${digits.slice(1)}`;
  if (!digits.startsWith('7')) digits = `7${digits}`;
  digits = digits.slice(0, 11);

  const local = digits.slice(1);
  const a = local.slice(0, 3);
  const b = local.slice(3, 6);
  const c = local.slice(6, 8);
  const d = local.slice(8, 10);

  let out = '+7';
  if (a) out += ` (${a}`;
  if (a.length === 3) out += ')';
  if (b) out += ` ${b}`;
  if (c) out += `-${c}`;
  if (d) out += `-${d}`;
  return out;
}

export function formatEmailInput(value: string): string {
  return value.replace(/\s+/g, '').toLowerCase();
}

export function formatNameInput(value: string): string {
  // \p{L}/\p{M} — буквы и диакритика любых алфавитов; разрешены пробел, ' и -.
  return value.replace(/[^\p{L}\p{M}\s'-]/gu, '').slice(0, 40);
}

export function formatCodeInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}

export function formatPasswordInput(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .slice(0, 128);
}

// --- Валидация (сообщения совпадают с вебом) ---

export function validateName(value: string): string {
  const name = value.trim();
  if (!name) return 'Укажите имя';
  if (name.length < 2) return 'Имя слишком короткое';
  if (name.length > 40) return 'Имя слишком длинное';
  return '';
}

export function validateEmail(value: string): string {
  const email = formatEmailInput(value);
  if (!email) return 'Укажите email';
  if (!EMAIL_RE.test(email)) return 'Введите корректный email';
  return '';
}

export function validatePhone(value: string): string {
  const phone = value.trim();
  if (!phone) return 'Укажите номер телефона';
  if (!/^\+7\d{10}$/.test(normalizePhone(phone))) {
    return 'Введите полный номер телефона';
  }
  return '';
}

export function validatePassword(
  value: string,
  { required = true, strict = false }: { required?: boolean; strict?: boolean } = {},
): string {
  if (!value) return required ? 'Укажите пароль' : '';
  if (value.length < 8) return 'Пароль должен быть не короче 8 символов';
  if (value.length > 128) return 'Пароль слишком длинный';
  if (strict) {
    if (!/\d/.test(value)) return 'Добавьте хотя бы одну цифру';
    if (!/[^\w\s]/.test(value)) return 'Добавьте специальный символ';
  }
  return '';
}

export function validatePasswordConfirm(password: string, confirm: string): string {
  if (!confirm) return 'Подтвердите пароль';
  if (password !== confirm) return 'Пароли не совпадают';
  return '';
}

export function validateVerificationCode(value: string): string {
  if (!/^\d{6}$/.test(formatCodeInput(value))) return 'Введите 6 цифр из письма';
  return '';
}

// --- API ---

// Ответ POST /api/auth/register — server/api/auth/register.post.ts:
//   return { requiresVerification: true, email: verification.email, sent }
export type RegisterResponse = {
  requiresVerification: boolean;
  email: string;
  sent: boolean;
};

// Тело запроса сверено с register.post.ts и с веб-формой (AuthPanel.vue):
// email, password, name, acceptedTerms === true (иначе 400), termsVersion —
// только '2026-12-20' (иначе 400 «Terms consent is required»). Телефона в
// веб-форме нет, сервер принимает его отсутствие (phone необязателен) —
// поэтому мобильная форма тоже его не отправляет.
export async function register(
  email: string,
  password: string,
  name: string,
  acceptedTerms: boolean,
  turnstileToken = '',
): Promise<RegisterResponse> {
  return apiRequest<RegisterResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: email.trim().toLowerCase(),
      password,
      name: name.trim(),
      acceptedTerms,
      termsVersion: TERMS_VERSION,
      turnstileToken,
    }),
  });
}

// Ответ POST /api/auth/email-verification/verify — server/api/auth/email-verification/verify.post.ts:
//   тело { email, code }, где code — строка из 6 цифр;
//   ответ { user, subscription, welcome, session } — сессия выдаётся сразу,
//   как в /api/auth/mobile-login, поэтому после подтверждения можно входить.
export type VerifyEmailResponse = {
  user: { id: string; email: string; name: string; avatar?: string };
  subscription: { active: boolean; expiresAt: string };
  welcome: boolean;
  session: string;
};

export async function verifyEmail(
  email: string,
  code: string,
): Promise<VerifyEmailResponse> {
  return apiRequest<VerifyEmailResponse>('/api/auth/email-verification/verify', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), code: code.trim() }),
  });
}

// Ответ POST /api/auth/email-verification/resend — email-verification/resend.post.ts:
//   тело { email } (turnstileToken нужен только если капча включена на сервере);
//   ответ { ok, sent }.
export async function resendVerificationCode(
  email: string,
  turnstileToken = '',
): Promise<{ ok: boolean; sent: boolean }> {
  return apiRequest<{ ok: boolean; sent: boolean }>(
    '/api/auth/email-verification/resend',
    {
      method: 'POST',
      body: JSON.stringify({ email: email.trim().toLowerCase(), turnstileToken }),
    },
  );
}

// Ответ POST /api/auth/password-reset/request — password-reset/request.post.ts:
//   тело { email }, ответ { ok, sent }. sent === false означает «профиль не
//   найден» — веб показывает на это отдельный текст.
export type PasswordResetRequestResponse = { ok: boolean; sent?: boolean };

export async function requestPasswordReset(
  email: string,
  turnstileToken = '',
): Promise<PasswordResetRequestResponse> {
  return apiRequest<PasswordResetRequestResponse>('/api/auth/password-reset/request', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), turnstileToken }),
  });
}

// Ответ POST /api/auth/password-reset/confirm — password-reset/confirm.post.ts:
//   тело { token, password }, пароль не короче 8 символов, ответ { ok }.
export async function confirmPasswordReset(
  token: string,
  password: string,
): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>('/api/auth/password-reset/confirm', {
    method: 'POST',
    body: JSON.stringify({ token: token.trim(), password }),
  });
}

// Сообщения Cloudflare Turnstile сервер отдаёт как statusMessage — показываем их
// вместо общих текстов, как getCaptchaErrorMessage в вебе.
export function captchaErrorMessage(cause: unknown): string {
  const message = cause instanceof ApiError ? cause.message : '';
  return /робот|Проверка не прошла/i.test(message) ? message : '';
}
