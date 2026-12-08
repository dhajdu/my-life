import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Switch, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { Ionicons } from "@expo/vector-icons";
import { formatDate } from "@shared/format";
import { today } from "@/lib/dates";
import {
  cardExpired, deleteLogin, loadLogins, noPassword, revealPassword, LOGIN_CATEGORIES, LOGIN_STATUS_LABEL, LOGIN_STATUSES, loginForm, needsWork, saveLogin,
  type Login, type LoginForm, type LoginStatus,
} from "@/lib/settings";
import { b, Chip, errText, Field, Input, Line, Page, Select, useLoad, type Tone } from "@/business/ui";
import { useToast } from "@/toast";
import { Button, C, Card, Err, Loading, Muted, Segmented } from "@/ui";

type View_ = "open" | "todo" | "closed";
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// The one chip a row shows: what needs doing first, else 2FA.
function rowChip(l: Login, day: string): { label: string; tone: Tone } | null {
  if (l.status !== "active") return { label: LOGIN_STATUS_LABEL[l.status], tone: l.status === "closed" ? "gray" : "magenta" };
  if (cardExpired(l, day)) return { label: "Card expired", tone: "magenta" };
  if (noPassword(l)) return { label: "No password", tone: "blue" };
  if (l.has_2fa) return { label: "2FA", tone: "mint" };
  return null;
}

// Settings › Accounts: every login, who it belongs to and what to do with it.
// Passwords are encrypted in Vault and shown only when the eye is tapped;
// account numbers show as they are. View, add, edit and delete, as on the web.
export default function Accounts() {
  const { data, error, refreshing, refresh } = useLoad(useCallback(() => loadLogins(), []));
  const toast = useToast();
  const [view, setView] = useState<View_>("open");
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const day = today();

  const all = data ?? [];
  const entities = [...new Set(["Personal", ...all.map((l) => l.entity)])].sort();
  const shown = all.filter((l) => (view === "closed" ? l.status === "closed" : l.status !== "closed" && (view === "open" || needsWork(l, day))));
  const groups = new Map<string, Login[]>();
  for (const l of shown) groups.set(l.entity, [...(groups.get(l.entity) ?? []), l]);
  const ordered = [...groups.entries()].sort(([a], [b]) => (a === "Personal" ? -1 : b === "Personal" ? 1 : a.localeCompare(b)));
  const todo = all.filter((l) => l.status !== "closed" && needsWork(l, day)).length;

  return (
    <Page title="Accounts" sub="Every login, who it belongs to and what to do with it. Passwords are encrypted and shown only when you tap the eye." refreshing={refreshing} onRefresh={refresh}>
      <Segmented<View_> value={view} onChange={setView} options={[{ value: "open", label: "Open" }, { value: "todo", label: todo ? `To do (${todo})` : "To do" }, { value: "closed", label: "Closed" }]} />
      {error ? <Err msg={error} /> : null}
      {!data && !error ? <Loading /> : null}

      {data ? (
        <Card title="Add an account" right={<Pressable onPress={() => setAdding((v) => !v)} accessibilityLabel={adding ? "Close" : "Add"} style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" }}><Ionicons name={adding ? "chevron-up" : "add-circle-outline"} size={22} color={C.blue} /></Pressable>}>
          {adding ? (
            <LoginFields
              key={all.length}
              initial={loginForm()}
              entities={entities}
              saveLabel="Add"
              onSave={async (f) => {
                await saveLogin(null, f);
                setAdding(false);
                refresh();
                toast("Added");
              }}
            />
          ) : (
            <Muted>Name, owner, login, password, account number and card hints.</Muted>
          )}
        </Card>
      ) : null}

      {data && ordered.length === 0 ? <Card><Muted>{view === "todo" ? "Nothing to do." : "No accounts here yet."}</Muted></Card> : null}

      {ordered.map(([entity, rows]) => (
        <Card key={entity} title={`${entity} · ${rows.length}`}>
          {rows.map((l) => {
            const chip = rowChip(l, day);
            const on = open === l.id;
            return (
              <View key={l.id}>
                <Pressable onPress={() => { setOpen(on ? null : l.id); setEditing(null); }} style={({ pressed }) => [b.row, pressed && { opacity: 0.5 }]}>
                  <Text style={b.rowTitle} numberOfLines={1}>{l.name}</Text>
                  {chip ? <Chip label={chip.label} tone={chip.tone} /> : null}
                  <Ionicons name={on ? "chevron-up" : "chevron-down"} size={16} color={C.muted} style={{ flexShrink: 0 }} />
                </Pressable>
                {on ? (
                  editing === l.id ? (
                    <View style={{ paddingVertical: 10 }}>
                      <LoginFields
                        initial={loginForm(l)}
                        saved={!!l.password_secret}
                        entities={entities}
                        saveLabel="Save"
                        onSave={async (f) => {
                          await saveLogin(l.id, f);
                          setEditing(null);
                          refresh();
                          toast("Saved");
                        }}
                        onDelete={() =>
                          Alert.alert(`Delete ${l.name}?`, "This removes the account from the list. It cannot be undone.", [
                            { text: "Cancel", style: "cancel" },
                            { text: "Delete", style: "destructive", onPress: () => deleteLogin(l.id).then(() => { setOpen(null); refresh(); toast({ text: "Deleted", icon: "trash" }); }).catch((e) => Alert.alert("Could not delete", errText(e))) },
                          ])
                        }
                        onCancel={() => setEditing(null)}
                      />
                    </View>
                  ) : (
                    <View style={{ paddingVertical: 8 }}>
                      <Line k="Category">{cap(l.category)}</Line>
                      <Line k="Status">{LOGIN_STATUS_LABEL[l.status]}</Line>
                      {l.login ? <Line k="Login"><Text style={{ color: C.text, fontSize: 15 }} selectable>{l.login}</Text></Line> : null}
                      {l.password_secret ? <Line k="Password"><SavedPassword id={l.id} /></Line> : null}
                      {l.vault_ref ? <Line k="Vault">{l.vault_ref}</Line> : null}
                      {l.account_number ? <Line k="Account no."><Text style={{ color: C.text, fontSize: 15 }} selectable>{l.account_number}</Text></Line> : null}
                      {l.member_number ? <Line k="Member no."><Text style={{ color: C.text, fontSize: 15 }} selectable>{l.member_number}</Text></Line> : null}
                      {l.card_last4 ? (
                        <Line k="Card">
                          <Text style={{ color: cardExpired(l, day) ? C.magenta : C.text, fontSize: 15 }}>
                            ••{l.card_last4}{l.card_expires ? ` ${cardExpired(l, day) ? "expired" : "exp"} ${formatDate(l.card_expires, { month: "short", year: "2-digit" })}` : ""}
                          </Text>
                        </Line>
                      ) : null}
                      <Line k="Two-factor">{l.has_2fa ? "On" : "Off"}</Line>
                      {l.url ? (
                        <Line k="Website">
                          <Text style={{ color: C.blue, fontSize: 15 }} numberOfLines={1} onPress={() => Linking.openURL(l.url!).catch(() => undefined)}>{l.url}</Text>
                        </Line>
                      ) : null}
                      {l.notes ? <Line k="Notes">{l.notes}</Line> : null}
                      {l.checked_on ? <Line k="Checked">{formatDate(l.checked_on)}</Line> : null}
                      <Button label="Edit" kind="outline" onPress={() => setEditing(l.id)} />
                    </View>
                  )
                ) : null}
              </View>
            );
          })}
        </Card>
      ))}
    </Page>
  );
}

function LoginFields({ initial, entities, saved = false, saveLabel, onSave, onDelete, onCancel }: { initial: LoginForm; saved?: boolean; entities: string[]; saveLabel: string; onSave: (f: LoginForm) => Promise<void>; onDelete?: () => void; onCancel?: () => void }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<LoginForm>) => setF((cur) => ({ ...cur, ...patch }));
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave(f);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const plain = { autoCapitalize: "none" as const, autoCorrect: false, autoComplete: "off" as const };

  return (
    <View>
      <Field label="Name"><Input value={f.name} onChangeText={(name) => set({ name })} placeholder="Chase Business Checking" autoComplete="off" /></Field>
      <Field label="Belongs to">
        <Input value={f.entity} onChangeText={(entity) => set({ entity })} autoComplete="off" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingTop: 6 }} keyboardShouldPersistTaps="handled">
          {entities.map((e) => (
            <Pressable key={e} onPress={() => set({ entity: e })}>
              <Chip label={e} tone={e === f.entity ? "navy" : "gray"} />
            </Pressable>
          ))}
        </ScrollView>
      </Field>
      <Field label="Category">
        <Select value={f.category} onChange={(category) => set({ category })} title="Category" options={LOGIN_CATEGORIES.map((c) => ({ value: c as string, label: cap(c) }))} />
      </Field>
      <Field label="Status">
        <Select<LoginStatus> value={f.status} onChange={(status) => set({ status })} title="Status" options={LOGIN_STATUSES.map((s) => ({ value: s, label: LOGIN_STATUS_LABEL[s] }))} />
      </Field>
      <Field label="Login (username or email)"><Input value={f.login} onChangeText={(login) => set({ login })} {...plain} /></Field>
      <Field label="Password">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Input value={f.password} onChangeText={(password) => set({ password })} secureTextEntry={!showPw} placeholder={saved ? "Saved. Type to change it" : ""} textContentType="password" {...plain} />
          </View>
          <Pressable onPress={() => setShowPw((v) => !v)} accessibilityLabel={showPw ? "Hide password" : "Show password"} style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name={showPw ? "eye-off-outline" : "eye-outline"} size={22} color={C.blue} />
          </Pressable>
        </View>
        {saved ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 6 }}>
            <Text style={{ flex: 1, color: C.muted, fontSize: 14 }}>Remove the saved password</Text>
            <Switch value={f.clear_password} onValueChange={(clear_password) => set({ clear_password })} />
          </View>
        ) : null}
      </Field>
      <Field label="Password manager item"><Input value={f.vault_ref} onChangeText={(vault_ref) => set({ vault_ref })} placeholder="1Password › Chase AIO" autoComplete="off" /></Field>
      <Field label="Website"><Input value={f.url} onChangeText={(url) => set({ url })} placeholder="https://" keyboardType="url" {...plain} /></Field>
      <Field label="Account number"><Input value={f.account_number} onChangeText={(account_number) => set({ account_number })} {...plain} /></Field>
      <Field label="Member or loyalty number"><Input value={f.member_number} onChangeText={(member_number) => set({ member_number })} {...plain} /></Field>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field label="Card, last 4"><Input value={f.card_last4} onChangeText={(card_last4) => set({ card_last4: card_last4.replace(/\D/g, "") })} keyboardType="number-pad" maxLength={4} {...plain} /></Field>
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Card expires"><Input value={f.card_expires} onChangeText={(card_expires) => set({ card_expires })} placeholder="YYYY-MM" keyboardType="numbers-and-punctuation" maxLength={7} {...plain} /></Field>
        </View>
      </View>
      <Field label="Notes"><Input value={f.notes} onChangeText={(notes) => set({ notes })} multiline minHeight={60} /></Field>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Text style={{ flex: 1, color: C.text, fontSize: 15 }}>Two-factor is on</Text>
        <Switch value={f.has_2fa} onValueChange={(has_2fa) => set({ has_2fa })} />
      </View>
      {error ? <Err msg={error} /> : null}
      <Button label={busy ? "Saving…" : saveLabel} onPress={save} disabled={busy || !f.name.trim()} />
      {onCancel || onDelete ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          {onCancel ? <View style={{ flex: 1 }}><Button label="Cancel" kind="outline" onPress={onCancel} disabled={busy} /></View> : null}
          {onDelete ? <View style={{ flex: 1 }}><Button label="Delete" kind="outline" onPress={onDelete} disabled={busy} /></View> : null}
        </View>
      ) : null}
    </View>
  );
}

// A saved password: dots until the eye is tapped, then fetched from Vault and
// shown for 30 seconds. Copy works either way.
function SavedPassword({ id }: { id: string }) {
  const [pw, setPw] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (pw === null) return;
    const t = setTimeout(() => setPw(null), 30_000);
    return () => clearTimeout(t);
  }, [pw]);
  const fetchPw = async () => (await revealPassword(id)) ?? "";
  const toggle = async () => {
    if (pw !== null) return setPw(null);
    setBusy(true);
    try {
      setPw(await fetchPw());
    } catch (e) {
      Alert.alert("Could not show the password", errText(e));
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(pw ?? (await fetchPw()));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      Alert.alert("Could not copy the password", errText(e));
    }
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Pressable onPress={toggle} disabled={busy} accessibilityLabel={pw !== null ? "Hide password" : "Show password"} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 }}>
        <Text style={[b.masked, { flexShrink: 1 }]} numberOfLines={1} selectable={false}>{pw ?? "••••••••"}</Text>
        <Ionicons name={pw !== null ? "eye-off-outline" : "eye-outline"} size={18} color={C.blue} style={{ flexShrink: 0 }} />
      </Pressable>
      <Pressable onPress={copy} style={{ flexShrink: 0, minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}>
        <Text style={b.link}>{copied ? "Copied" : "Copy"}</Text>
      </Pressable>
    </View>
  );
}
