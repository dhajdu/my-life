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

// The inventory never holds a secret. A long run of digits in free text is
// almost always a card or bank account number, so it is turned away.
const LONG_NUMBER = /(?:\d[ -]?){12,}/;

// Why an account can't be saved, or null. card_expires is a month (YYYY-MM).
export function loginProblem(l: { name: string | null; category: string; status: string; card_last4: string | null; card_expires: string | null; login: string | null; notes: string | null }): string | null {
  if (!l.name) return 'Give the account a name';
  if (!LOGIN_CATEGORIES.includes(l.category as never) || !LOGIN_STATUSES.includes(l.status as never)) return 'Invalid category or status';
  if (l.card_last4 && !/^\d{4}$/.test(l.card_last4)) return 'Card: the last four digits only';
  if (l.card_expires && !/^\d{4}-\d{2}$/.test(l.card_expires)) return 'Card expiry must be a month';
  if ([l.login, l.notes].some((s) => s && LONG_NUMBER.test(s))) return 'That looks like a card or account number. Keep it in the password manager.';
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
