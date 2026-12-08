import { useCallback, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { EditField } from "@/Editor";
import { useToast } from "@/toast";
import { Button, C, Card, Err, Loading, Screen } from "@/ui";
import { deleteTrip, loadTrip, updateTripNotes, updateTripPurpose, updateTripTitle } from "@/travel/data";
import { countdown, fmtDay, fmtRange, nightsLabel, nightsOf, purposeLabel, todayKey } from "@/travel/format";
import { Chip, Empty, Itinerary, PurposeChip, t } from "@/travel/ui";
import { TRAVEL_HEADER, useLoad } from "@/travel/views";
import type { Purpose } from "@/travel/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function excerpt(md: string, n = 220): string {
  const text = md.replace(/[#>*_`[\]]/g, "").replace(/\s+/g, " ").trim();
  return text.length > n ? `${text.slice(0, n).trimEnd()}…` : text;
}

// One trip: its title, purpose and notes read first and edit on tap, read its itinerary and what was
// written during it, or delete it (its bookings are marked cancelled).
export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const valid = !!id && UUID.test(id);
  const load = useCallback(() => (valid ? loadTrip(id) : Promise.resolve(null)), [id, valid]);
  const { data, loaded, error, refreshing, refresh } = useLoad(load);

  const toast = useToast();
  const [showCancelled, setShowCancelled] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const setPurpose = async (id: string, from: Purpose, to: Purpose) => {
    setBusy("purpose");
    setSaveError(null);
    try {
      await updateTripPurpose(id, to);
      toast({ text: `Moved to ${purposeLabel[to]}`, undo: () => updateTripPurpose(id, from).then(refresh).catch((e) => setSaveError(e instanceof Error ? e.message : String(e))) });
      refresh();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const confirmDelete = () => {
    if (!data) return;
    Alert.alert(`Delete "${data.trip.title}"?`, "Its flights and hotels are marked cancelled.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Delete trip",
        style: "destructive",
        onPress: async () => {
          setBusy("delete");
          try {
            await deleteTrip(data.trip.id);
            toast({ text: "Trip deleted", icon: "trash" });
            router.replace("/travel");
          } catch (e) {
            setSaveError(e instanceof Error ? e.message : String(e));
            setBusy(null);
          }
        },
      },
    ]);
  };

  if (!valid) {
    return (
      <Screen title="Trip not found">
        <Stack.Screen options={TRAVEL_HEADER} />
        <Empty>This link does not point to a trip.</Empty>
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen title="Trip">
        <Stack.Screen options={TRAVEL_HEADER} />
        {error ? <Err msg={error} /> : loaded ? <Empty>Trip not found. It may have been deleted.</Empty> : <Loading />}
      </Screen>
    );
  }

  const { trip, legs, written } = data;
  const lastDay = trip.end_on ?? trip.start_on;
  const today = todayKey();
  const status = lastDay < today ? null : countdown(trip, today);
  const active = legs.filter((l) => l.status !== "cancelled");
  const cancelled = legs.filter((l) => l.status === "cancelled");

  return (
    <Screen title={trip.title} sub={`${fmtRange(trip.start_on, trip.end_on)}${trip.end_on ? ` · ${nightsLabel(nightsOf(trip))}` : ""}`} refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={TRAVEL_HEADER} />
      <View style={s.chips}>
        <PurposeChip purpose={trip.purpose} />
        {status ? <Chip tone={status === "Now" ? [C.magenta, "#fff"] : [C.mint, C.onAccent]}>{status}</Chip> : null}
        {trip.title_locked ? <Text style={t.small}>Title set by you</Text> : null}
      </View>

      <Card title="Title and purpose">
        <EditField
          label="Trip title"
          value={trip.title}
          placeholder="Trip title"
          maxLength={200}
          multiline={false}
          onSave={async (v) => {
            if (!v) throw new Error("A trip needs a title.");
            await updateTripTitle(trip.id, v);
            refresh();
          }}
        />
        <Text style={[t.small, { marginTop: 2 }]}>Saving a title locks it, so the trip builder will not rename it.</Text>
        <View style={s.purposes}>
          {(["business", "eo", "personal"] as Purpose[]).map((p) => (
            <View key={p} style={{ flex: 1 }}>
              <Button
                label={purposeLabel[p]}
                kind={trip.purpose === p ? "solid" : "outline"}
                disabled={!!busy || trip.purpose === p}
                onPress={() => setPurpose(trip.id, trip.purpose, p)}
              />
            </View>
          ))}
        </View>
      </Card>
      {saveError ? <Err msg={saveError} /> : null}

      <Card title="Itinerary">
        {active.length > 0 ? <Itinerary legs={active} /> : <Empty>No bookings on this trip. Flights and hotels arrive from Gmail.</Empty>}
        {cancelled.length > 0 ? (
          <View style={{ marginTop: 8 }}>
            <Pressable onPress={() => setShowCancelled((v) => !v)} style={{ minHeight: 44, justifyContent: "center" }}>
              <Text style={s.toggle}>{showCancelled ? "Hide cancelled" : `Cancelled (${cancelled.length})`}</Text>
            </Pressable>
            {showCancelled ? <Itinerary legs={cancelled} muted /> : null}
          </View>
        ) : null}
      </Card>

      <Card title="Written during this trip">
        {written.length > 0 ? (
          written.map((e) => (
            <View key={e.id} style={s.entry}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={[t.small, { fontWeight: "700" }]}>{fmtDay(e.entry_date, true)}</Text>
                {e.kind !== "journal" ? <Chip>{e.kind.replace("_", " ")}</Chip> : null}
              </View>
              {e.title ? <Text style={s.entryTitle}>{e.title}</Text> : null}
              {e.body_md ? <Text style={t.stopDetail}>{excerpt(e.body_md)}</Text> : null}
            </View>
          ))
        ) : (
          <Empty>Journal entries dated inside this trip show up here. None yet.</Empty>
        )}
      </Card>

      <Card title="Notes">
        <EditField
          label="Notes"
          value={trip.notes ?? ""}
          placeholder="Who you met, what happened, what to remember."
          maxLength={20000}
          minLines={3}
          onSave={async (v) => {
            await updateTripNotes(trip.id, v);
            refresh();
          }}
        />
      </Card>

      <Button label={busy === "delete" ? "Deleting…" : "Delete trip"} kind="outline" disabled={!!busy} onPress={confirmDelete} />
    </Screen>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 8 },
  toggle: { color: C.blue, fontWeight: "700", fontSize: 14, paddingVertical: 6 },
  purposes: { flexDirection: "row", gap: 8, marginTop: 4 },
  entry: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  entryTitle: { color: C.navy, fontWeight: "700", fontSize: 15, marginTop: 2 },
});
