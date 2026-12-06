import { useCallback, useState } from "react";
import { Alert, Pressable, Switch, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import {
  ADDRESS_KIND_LABEL, ADDRESS_KINDS, addressForm, addressLines, deleteAddress, loadAddresses, saveAddress,
  type Address, type AddressForm, type AddressKind,
} from "@/lib/settings";
import { b, Chip, errText, Field, Input, Page, Select, useLoad } from "@/business/ui";
import { useToast } from "@/toast";
import { Button, C, Card, Err, Loading, Muted } from "@/ui";

// Settings › Addresses: home, family and company addresses, grouped by kind,
// current first. View, add, edit and delete, as on the web.
export default function Addresses() {
  const { data, error, refreshing, refresh } = useLoad(useCallback(() => loadAddresses(), []));
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const all = data ?? [];

  const copy = async (a: Address) => {
    await Clipboard.setStringAsync([a.label, ...addressLines(a)].join("\n")).catch(() => undefined);
    toast({ text: "Copied", icon: "copy" });
  };

  return (
    <Page title="Addresses" sub="Home, family and company addresses in one place" refreshing={refreshing} onRefresh={refresh}>
      {error ? <Err msg={error} /> : null}
      {!data && !error ? <Loading /> : null}

      {data ? (
        <Card title="Add an address" right={<Pressable onPress={() => setAdding((v) => !v)} accessibilityLabel={adding ? "Close" : "Add"} style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" }}><Ionicons name={adding ? "chevron-up" : "add-circle-outline"} size={22} color={C.blue} /></Pressable>}>
          {adding ? (
            <AddressFields
              key={all.length}
              initial={addressForm()}
              saveLabel="Add"
              onSave={async (f) => {
                await saveAddress(null, f);
                setAdding(false);
                refresh();
                toast("Added");
              }}
            />
          ) : (
            <Muted>Whose or what, street, city, country.</Muted>
          )}
        </Card>
      ) : null}

      {data && all.length === 0 ? <Card><Muted>No addresses yet.</Muted></Card> : null}

      {ADDRESS_KINDS.map((kind) => {
        const rows = all.filter((a) => a.kind === kind).sort((x, y) => Number(y.is_current) - Number(x.is_current));
        if (!rows.length) return null;
        return (
          <Card key={kind} title={ADDRESS_KIND_LABEL[kind]}>
            {rows.map((a, i) => (
              <View key={a.id} style={{ paddingVertical: 10, borderTopWidth: i ? 0.5 : 0, borderTopColor: C.line, opacity: a.is_current || editing === a.id ? 1 : 0.6 }}>
                {editing === a.id ? (
                  <AddressFields
                    initial={addressForm(a)}
                    saveLabel="Save"
                    onSave={async (f) => {
                      await saveAddress(a.id, f);
                      setEditing(null);
                      refresh();
                      toast("Saved");
                    }}
                    onCancel={() => setEditing(null)}
                    onDelete={() =>
                      Alert.alert(`Delete ${a.label}?`, "This removes the address. It cannot be undone.", [
                        { text: "Cancel", style: "cancel" },
                        { text: "Delete", style: "destructive", onPress: () => deleteAddress(a.id).then(() => { setEditing(null); refresh(); toast({ text: "Deleted", icon: "trash" }); }).catch((e) => Alert.alert("Could not delete", errText(e))) },
                      ])
                    }
                  />
                ) : (
                  <>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text style={{ flex: 1, color: C.navy, fontSize: 15, fontWeight: "700" }} numberOfLines={2}>{a.label}</Text>
                      {!a.is_current ? <Chip label="Old" /> : null}
                    </View>
                    <Pressable onLongPress={() => copy(a)}>
                      {addressLines(a).map((s, j) => <Text key={j} style={{ color: C.text, fontSize: 15, lineHeight: 21 }} selectable>{s}</Text>)}
                    </Pressable>
                    {a.notes ? <Text style={[b.muted, { marginTop: 4 }]}>{a.notes}</Text> : null}
                    <View style={{ flexDirection: "row", gap: 16, marginTop: 6 }}>
                      <Pressable onPress={() => setEditing(a.id)} style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" }}><Text style={b.link}>Edit</Text></Pressable>
                      <Pressable onPress={() => copy(a)} style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" }}><Text style={b.link}>Copy</Text></Pressable>
                    </View>
                  </>
                )}
              </View>
            ))}
          </Card>
        );
      })}
    </Page>
  );
}

function AddressFields({ initial, saveLabel, onSave, onCancel, onDelete }: { initial: AddressForm; saveLabel: string; onSave: (f: AddressForm) => Promise<void>; onCancel?: () => void; onDelete?: () => void }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<AddressForm>) => setF((cur) => ({ ...cur, ...patch }));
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
  const field = (key: "label" | "line1" | "line2" | "city" | "region" | "postal_code" | "country", label: string) => (
    <Field label={label}><Input value={f[key]} onChangeText={(v) => set({ [key]: v } as Partial<AddressForm>)} autoComplete="off" /></Field>
  );

  return (
    <View>
      {field("label", "Label (whose or what)")}
      <Field label="Kind">
        <Select<AddressKind> value={f.kind} onChange={(kind) => set({ kind })} title="Kind" options={ADDRESS_KINDS.map((k) => ({ value: k, label: ADDRESS_KIND_LABEL[k] }))} />
      </Field>
      {field("line1", "Street")}
      {field("line2", "Unit, floor, building")}
      {field("city", "City")}
      {field("region", "State or province")}
      {field("postal_code", "Postal code")}
      {field("country", "Country")}
      <Field label="Notes"><Input value={f.notes} onChangeText={(notes) => set({ notes })} multiline minHeight={60} /></Field>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Text style={{ flex: 1, color: C.text, fontSize: 15 }}>Current address</Text>
        <Switch value={f.is_current} onValueChange={(is_current) => set({ is_current })} />
      </View>
      {error ? <Err msg={error} /> : null}
      <Button label={busy ? "Saving…" : saveLabel} onPress={save} disabled={busy || !f.label.trim()} />
      {onCancel || onDelete ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          {onCancel ? <View style={{ flex: 1 }}><Button label="Cancel" kind="outline" onPress={onCancel} disabled={busy} /></View> : null}
          {onDelete ? <View style={{ flex: 1 }}><Button label="Delete" kind="outline" onPress={onDelete} disabled={busy} /></View> : null}
        </View>
      ) : null}
    </View>
  );
}
