import { useCallback, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useToast } from "@/toast";
import { today } from "@/lib/dates";
import { avg, last, series, setValue, SLUG, type Point, type Slug } from "@/lib/metrics";
import { Bars } from "@/Spark";
import { Button, C, Card, Err, fmt, Loading, Row, s, Stat } from "@/ui";
import { Page } from "@/business/ui";

// Body: the body's numbers (weight, sleep) with quick entry,
// from `measurements` as on /life/health and /life/health/medical.
export default function Body() {
  const router = useRouter();
  const [m, setM] = useState<Record<string, Point[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setM(await series([SLUG.weight, SLUG.sleep, SLUG.rhr], 30));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const w = last(m[SLUG.weight]);
  return (
    <Page title="Body" sub="Weight and sleep" refreshing={loading} onRefresh={load}>
      {error ? <Err msg={error} /> : null}
      {loading && !w ? <Loading /> : null}
      <Card title="Weight" right={<Text style={{ color: C.muted }}>{w ? w.date : ""}</Text>}>
        <View style={s.stats}>
          <Stat label="Latest" value={fmt(w?.value, 1)} unit="kg" />
          <Stat label="7-day avg" value={fmt(avg((m[SLUG.weight] ?? []).slice(-7)), 1)} unit="kg" />
        </View>
        <Bars points={m[SLUG.weight] ?? []} days={30} />
        <Entry slug={SLUG.weight} unit="kg" placeholder="Today's weight" onSaved={load} />
      </Card>
      <Card title="Sleep" right={<Text style={{ color: C.muted }}>7-day avg {fmt(avg((m[SLUG.sleep] ?? []).slice(-7)), 1)} h</Text>}>
        <Bars points={m[SLUG.sleep] ?? []} color={C.violet} />
      </Card>
      <Card>
        <Row label="Medical: bloodwork and the record" onPress={() => router.push("/health/medical")} />
      </Card>
    </Page>
  );
}

function Entry({ slug, unit, placeholder, onSaved }: { slug: Slug; unit: string; placeholder: string; onSaved: () => void }) {
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const save = async () => {
    const n = Number(v.replace(",", "."));
    if (!Number.isFinite(n) || n <= 0) return setError("Enter a number.");
    setBusy(true);
    setError(null);
    try {
      await setValue(slug, today(), n);
      toast(`Saved ${n} ${unit}`);
      setV("");
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ marginTop: 8 }}>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <TextInput style={[s.input, { flex: 1 }]} placeholder={placeholder} keyboardType="decimal-pad" value={v} onChangeText={setV} returnKeyType="done" onSubmitEditing={save} />
        <Text style={{ color: C.muted }}>{unit}</Text>
      </View>
      {error ? <Err msg={error} /> : null}
      {v ? <Button label={busy ? "Saving…" : "Save for today"} onPress={save} disabled={busy} /> : null}
    </View>
  );
}
