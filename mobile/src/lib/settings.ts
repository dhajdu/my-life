// Settings › Accounts, Addresses and IDs, against the same rows as the web
// (logins, addresses, id_cards and the life-files bucket), read and written
// directly under RLS as the web's server actions do. The choices and the
// account checks come from the website's shared module.
//
// These rows are sensitive. Nothing here logs them or keeps a copy: they live
// in screen state only, never in AsyncStorage.
import { supabase } from "@/auth/supabase";
import { today } from "./dates";
import { ADDRESS_KINDS, ID_TYPES, loginProblem, type AddressKind, type IdType, type LoginStatus } from "@shared/settings";

export {
  ADDRESS_KIND_LABEL, ADDRESS_KINDS, ID_TYPE_LABEL, ID_TYPES, LOGIN_CATEGORIES, LOGIN_STATUS_LABEL, LOGIN_STATUSES,
  type AddressKind, type IdType, type LoginStatus,
} from "@shared/settings";

const check = <T,>(r: { data: T; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

// As the web's str(): trimmed, empty is null, capped.
const opt = (v: string, max: number) => {
  const s = v.trim();
  return s ? s.slice(0, max) : null;
};

// ---- Accounts

export type Login = {
  id: string;
  name: string;
  entity: string;
  category: string;
  login: string | null;
  url: string | null;
  vault_ref: string | null;
  has_2fa: boolean;
  status: LoginStatus;
  card_last4: string | null;
  card_expires: string | null;
  member_number: string | null;
  account_number: string | null;
  password_secret: string | null;
  checked_on: string | null;
  notes: string | null;
};

export type LoginForm = {
  name: string; entity: string; category: string; status: LoginStatus; login: string; url: string; vault_ref: string;
  member_number: string; account_number: string; card_last4: string; card_expires: string; notes: string; has_2fa: boolean;
  password: string; clear_password: boolean;
};

export const loginForm = (l?: Login): LoginForm => ({
  name: l?.name ?? "",
  entity: l?.entity ?? "Personal",
  category: l?.category ?? "other",
  status: l?.status ?? "active",
  login: l?.login ?? "",
  url: l?.url ?? "",
  vault_ref: l?.vault_ref ?? "",
  member_number: l?.member_number ?? "",
  account_number: l?.account_number ?? "",
  password: "",
  clear_password: false,
  card_last4: l?.card_last4 ?? "",
  card_expires: l?.card_expires?.slice(0, 7) ?? "",
  notes: l?.notes ?? "",
  has_2fa: l?.has_2fa ?? false,
});

export async function loadLogins(): Promise<Login[]> {
  return (check(await supabase().from("logins").select("*").order("name")) ?? []) as Login[];
}

export const cardExpired = (l: Login, day: string) => !!l.card_expires && l.card_expires < `${day.slice(0, 7)}-01`;

// Something to do: a password to change, an account to close, a card past its
// expiry, or a secret not yet in the password manager.
// No password saved here or in the password manager.
export const noPassword = (l: Login) => !l.password_secret && !l.vault_ref;
export const needsWork = (l: Login, day: string) => l.status === "rotate" || l.status === "close" || cardExpired(l, day) || noPassword(l);

export async function saveLogin(id: string | null, f: LoginForm): Promise<void> {
  const name = opt(f.name, 500);
  const category = opt(f.category, 500) ?? "other";
  const status = opt(f.status, 500) ?? "active";
  const last4 = opt(f.card_last4, 500);
  const expires = opt(f.card_expires, 500);
  const login = opt(f.login, 500);
  const notes = opt(f.notes, 500);
  const problem = loginProblem({ name, category, status, card_last4: last4, card_expires: expires, login, notes });
  if (problem || !name) throw new Error(problem ?? "Give the account a name");
  const row = {
    name,
    entity: opt(f.entity, 500) ?? "Personal",
    category,
    status,
    login,
    url: opt(f.url, 500),
    vault_ref: opt(f.vault_ref, 500),
    has_2fa: f.has_2fa,
    card_last4: last4,
    card_expires: expires ? `${expires}-01` : null,
    member_number: opt(f.member_number, 500),
    account_number: opt(f.account_number, 500),
    notes,
    checked_on: today(),
  };
  const saved = check(id ? await supabase().from("logins").update(row).eq("id", id).select("id").single() : await supabase().from("logins").insert(row).select("id").single()) as { id: string };
  // The password goes to Vault (encrypted): blank keeps the saved one.
  const password = f.password.slice(0, 500);
  if (password || f.clear_password) check(await supabase().rpc("login_password_set", { p_login: saved.id, p_password: password }));
}

// The saved password, decrypted. The database checks the caller owns the account.
export async function revealPassword(id: string): Promise<string | null> {
  return (check(await supabase().rpc("login_password_reveal", { p_login: id })) as string | null) ?? null;
}

export async function deleteLogin(id: string): Promise<void> {
  check(await supabase().from("logins").delete().eq("id", id));
}

// ---- Addresses

export type Address = {
  id: string;
  label: string;
  kind: AddressKind;
  line1: string | null;
  line2: string | null;
  city: string | null;
  region: string | null;
  postal_code: string | null;
  country: string | null;
  is_current: boolean;
  notes: string | null;
};

export type AddressForm = { label: string; kind: AddressKind; line1: string; line2: string; city: string; region: string; postal_code: string; country: string; notes: string; is_current: boolean };

export const addressForm = (a?: Address): AddressForm => ({
  label: a?.label ?? "",
  kind: a?.kind ?? "home",
  line1: a?.line1 ?? "",
  line2: a?.line2 ?? "",
  city: a?.city ?? "",
  region: a?.region ?? "",
  postal_code: a?.postal_code ?? "",
  country: a?.country ?? "",
  notes: a?.notes ?? "",
  is_current: a?.is_current ?? true,
});

export function addressLines(a: Address): string[] {
  const place = [a.city, [a.region, a.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return [a.line1, a.line2, place, a.country].filter((s): s is string => !!s);
}

export async function loadAddresses(): Promise<Address[]> {
  return (check(await supabase().from("addresses").select("*").order("label")) ?? []) as Address[];
}

export async function saveAddress(id: string | null, f: AddressForm): Promise<void> {
  const label = opt(f.label, 500);
  if (!label) throw new Error("Give the address a label");
  if (!ADDRESS_KINDS.includes(f.kind)) throw new Error("Invalid kind");
  const row = {
    label,
    kind: f.kind,
    line1: opt(f.line1, 500),
    line2: opt(f.line2, 500),
    city: opt(f.city, 500),
    region: opt(f.region, 500),
    postal_code: opt(f.postal_code, 500),
    country: opt(f.country, 500),
    is_current: f.is_current,
    notes: opt(f.notes, 500),
  };
  check(id ? await supabase().from("addresses").update(row).eq("id", id) : await supabase().from("addresses").insert(row));
}

export async function deleteAddress(id: string): Promise<void> {
  check(await supabase().from("addresses").delete().eq("id", id));
}

// ---- IDs

const BUCKET = "life-files";

export type IdCard = { id: string; id_number: string; person: string; type: IdType; image_front_path: string | null; image_back_path: string | null };
export type IdForm = { id_number: string; person: string; type: IdType };

export const idForm = (c?: IdCard): IdForm => ({ id_number: c?.id_number ?? "", person: c?.person ?? "Me", type: c?.type ?? "driver_license" });

export async function loadIdCards(): Promise<IdCard[]> {
  return (check(await supabase().from("id_cards").select("*").order("person").order("type")) ?? []) as IdCard[];
}

// Short-lived links to a card's photos, made only when the card is opened.
export async function idPhotoUrls(c: IdCard): Promise<{ front: string | null; back: string | null }> {
  const paths = [c.image_front_path, c.image_back_path].filter((p): p is string => !!p);
  if (!paths.length) return { front: null, back: null };
  const { data } = await supabase().storage.from(BUCKET).createSignedUrls(paths, 600);
  const url = new Map((data ?? []).map((s) => [s.path, s.signedUrl]));
  return { front: c.image_front_path ? url.get(c.image_front_path) ?? null : null, back: c.image_back_path ? url.get(c.image_back_path) ?? null : null };
}

export async function saveIdCard(id: string | null, f: IdForm): Promise<void> {
  const idNumber = opt(f.id_number, 200);
  if (!idNumber) throw new Error("Enter the ID number");
  if (!ID_TYPES.includes(f.type)) throw new Error("Invalid type");
  const row = { id_number: idNumber, person: opt(f.person, 200) ?? "Me", type: f.type };
  check(id ? await supabase().from("id_cards").update(row).eq("id", id) : await supabase().from("id_cards").insert(row));
}

// Deletes the card and its photos, as the web does.
export async function deleteIdCard(id: string): Promise<void> {
  const data = check(await supabase().from("id_cards").delete().eq("id", id).select("image_front_path, image_back_path").single()) as { image_front_path: string | null; image_back_path: string | null };
  const paths = [data.image_front_path, data.image_back_path].filter((p): p is string => !!p);
  if (paths.length) await supabase().storage.from(BUCKET).remove(paths);
}
