import { useCallback, useState } from "react";
import { Alert, Image, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  deleteIdCard, ID_TYPE_LABEL, ID_TYPES, idForm, idPhotoUrls, loadIdCards, saveIdCard,
  type IdCard, type IdForm, type IdType,
} from "@/lib/settings";
import { b, errText, Field, Input, Line, Masked, Page, Select, useLoad } from "@/business/ui";
import { useToast } from "@/toast";
import { Button, C, Card, Err, Loading, Muted } from "@/ui";

// Settings › IDs: driver licenses, passports and other ID cards. Numbers stay
// masked until tapped; photos load only when asked for, on short-lived links.
// View, add, edit and delete, as on the web. Photos are added on the website.
export default function Ids() {
  const { data, error, refreshing, refresh } = useLoad(useCallback(() => loadIdCards(), []));
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const cards = data ?? [];

  return (
    <Page title="IDs" sub="Driver licenses, passports and other ID cards" refreshing={refreshing} onRefresh={refresh}>
      {error ? <Err msg={error} /> : null}
      {!data && !error ? <Loading /> : null}

      {data ? (
        <Card title="Add an ID" right={<Pressable onPress={() => setAdding((v) => !v)} accessibilityLabel={adding ? "Close" : "Add"} style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" }}><Ionicons name={adding ? "chevron-up" : "add-circle-outline"} size={22} color={C.blue} /></Pressable>}>
          {adding ? (
            <IdFields
              key={cards.length}
              initial={idForm()}
              saveLabel="Add"
              onSave={async (f) => {
                await saveIdCard(null, f);
                setAdding(false);
                refresh();
                toast("Added");
              }}
            />
          ) : (
            <Muted>The number, whose it is and the kind of ID. Add photos of both sides on the website.</Muted>
          )}
        </Card>
      ) : null}

      {data && cards.length === 0 ? <Card><Muted>No IDs yet.</Muted></Card> : null}

      {cards.map((c) => (
        <Card key={c.id} title={`${c.person} · ${ID_TYPE_LABEL[c.type] ?? c.type}`}>
          {editing === c.id ? (
            <IdFields
              initial={idForm(c)}
              saveLabel="Save"
              onSave={async (f) => {
                await saveIdCard(c.id, f);
                setEditing(null);
                refresh();
                toast("Saved");
              }}
              onCancel={() => setEditing(null)}
              onDelete={() =>
                Alert.alert(`Delete this ${ID_TYPE_LABEL[c.type] ?? "ID"}?`, "This removes the ID and its photos. It cannot be undone.", [
                  { text: "Cancel", style: "cancel" },
                  { text: "Delete", style: "destructive", onPress: () => deleteIdCard(c.id).then(() => { setEditing(null); refresh(); toast({ text: "Deleted", icon: "trash" }); }).catch((e) => Alert.alert("Could not delete", errText(e))) },
                ])
              }
            />
          ) : (
            <>
              <Line k="ID number"><Masked value={c.id_number} label="ID number" /></Line>
              <Photos card={c} />
              <Button label="Edit" kind="outline" onPress={() => setEditing(c.id)} />
            </>
          )}
        </Card>
      ))}
    </Page>
  );
}

// The card's photos, fetched on tap (10-minute links) and dropped on Hide.
function Photos({ card }: { card: IdCard }) {
  const [urls, setUrls] = useState<{ front: string | null; back: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const has = !!(card.image_front_path || card.image_back_path);
  if (!has) return <Text style={[b.muted, { marginTop: 6 }]}>No photos.</Text>;

  const toggle = async () => {
    if (urls) return setUrls(null);
    setBusy(true);
    setError(null);
    try {
      setUrls(await idPhotoUrls(card));
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ marginTop: 6 }}>
      <Pressable onPress={toggle} style={{ minHeight: 44, justifyContent: "center" }}>
        <Text style={b.link}>{busy ? "Loading…" : urls ? "Hide photos" : "Show photos"}</Text>
      </Pressable>
      {error ? <Err msg={error} /> : null}
      {urls ? (
        <View style={{ gap: 8, marginTop: 8 }}>
          {(["front", "back"] as const).map((side) =>
            urls[side] ? (
              <Image key={side} source={{ uri: urls[side]!, cache: "reload" }} accessibilityLabel={side === "front" ? "Front" : "Back"} style={{ width: "100%", aspectRatio: 1.586, borderRadius: 10, backgroundColor: C.bg }} resizeMode="cover" />
            ) : (
              <View key={side} style={{ width: "100%", aspectRatio: 1.586, borderRadius: 10, borderWidth: 1, borderStyle: "dashed", borderColor: C.line, alignItems: "center", justifyContent: "center" }}>
                <Text style={b.muted}>{side === "front" ? "Front" : "Back"}: none</Text>
              </View>
            )
          )}
        </View>
      ) : null}
    </View>
  );
}

function IdFields({ initial, saveLabel, onSave, onCancel, onDelete }: { initial: IdForm; saveLabel: string; onSave: (f: IdForm) => Promise<void>; onCancel?: () => void; onDelete?: () => void }) {
  const [f, setF] = useState(initial);
  const [reveal, setReveal] = useState(!initial.id_number);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<IdForm>) => setF((cur) => ({ ...cur, ...patch }));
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

  return (
    <View>
      <Field label="ID number">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Input value={f.id_number} onChangeText={(id_number) => set({ id_number })} secureTextEntry={!reveal} autoCapitalize="characters" autoCorrect={false} autoComplete="off" textContentType="none" />
          </View>
          <Pressable onPress={() => setReveal((v) => !v)} style={{ flexShrink: 0, minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" }} accessibilityLabel={reveal ? "Hide number" : "Show number"}>
            <Ionicons name={reveal ? "eye-off-outline" : "eye-outline"} size={20} color={C.blue} />
          </Pressable>
        </View>
      </Field>
      <Field label="Person"><Input value={f.person} onChangeText={(person) => set({ person })} autoComplete="off" /></Field>
      <Field label="Type">
        <Select<IdType> value={f.type} onChange={(type) => set({ type })} title="Type" options={ID_TYPES.map((t) => ({ value: t, label: ID_TYPE_LABEL[t] }))} />
      </Field>
      {error ? <Err msg={error} /> : null}
      <Button label={busy ? "Saving…" : saveLabel} onPress={save} disabled={busy || !f.id_number.trim()} />
      {onCancel || onDelete ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          {onCancel ? <View style={{ flex: 1 }}><Button label="Cancel" kind="outline" onPress={onCancel} disabled={busy} /></View> : null}
          {onDelete ? <View style={{ flex: 1 }}><Button label="Delete" kind="outline" onPress={onDelete} disabled={busy} /></View> : null}
        </View>
      ) : null}
    </View>
  );
}
