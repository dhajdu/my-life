// Settings › Accounts, Addresses and IDs: the choices and the account checks,
// with no server imports. Shared by the website (each page's options.ts
// re-exports them, and the accounts action checks with loginProblem) and the
// iPhone app, so both accept the same rows.

export const LOGIN_CATEGORIES = ['bank', 'card', 'government', 'travel', 'work', 'dev', 'social', 'shopping', 'utility', 'other'] as const;
export const LOGIN_STATUSES = ['active', 'rotate', 'close', 'closed'] as const;
export type LoginStatus = (typeof LOGIN_STATUSES)[number];

export const LOGIN_STATUS_LABEL: Record<LoginStatus, string> = {
  active: 'Active',
  rotate: 'Change password',
  close: 'To close',
  closed: 'Closed',
};

// Passwords are kept encrypted (login_password_set), account numbers as is.
// A full card number in free text is still turned away: a run of 13 to 19
// digits that passes the card checksum (Luhn).
const DIGIT_RUN = /(?:\d[ -]?){13,19}/g;
function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
}
const hasCardNumber = (s: string) => (s.match(DIGIT_RUN) ?? []).some((m) => luhn(m.replace(/\D/g, '')));

// Why an account can't be saved, or null. card_expires is a month (YYYY-MM).
export function loginProblem(l: { name: string | null; category: string; status: string; card_last4: string | null; card_expires: string | null; login: string | null; notes: string | null }): string | null {
  if (!l.name) return 'Give the account a name';
  if (!LOGIN_CATEGORIES.includes(l.category as never) || !LOGIN_STATUSES.includes(l.status as never)) return 'Invalid category or status';
  if (l.card_last4 && !/^\d{4}$/.test(l.card_last4)) return 'Card: the last four digits only';
  if (l.card_expires && !/^\d{4}-\d{2}$/.test(l.card_expires)) return 'Card expiry must be a month';
  if ([l.login, l.notes].some((s) => s && hasCardNumber(s))) return 'That looks like a full card number. Keep only the last four.';
  return null;
}

export const ADDRESS_KINDS = ['home', 'family', 'business', 'mailing', 'other'] as const;
export type AddressKind = (typeof ADDRESS_KINDS)[number];
export const ADDRESS_KIND_LABEL: Record<AddressKind, string> = { home: 'Home', family: 'Family', business: 'Business', mailing: 'Mailing', other: 'Other' };

export const ID_TYPES = ['driver_license', 'passport', 'national_id', 'residence_card', 'visa', 'other'] as const;
export type IdType = (typeof ID_TYPES)[number];
export const ID_TYPE_LABEL: Record<IdType, string> = {
  driver_license: 'Driver license',
  passport: 'Passport',
  national_id: 'National ID',
  residence_card: 'Residence card',
  visa: 'Visa',
  other: 'Other',
};
