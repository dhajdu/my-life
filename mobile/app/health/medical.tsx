import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { Stack, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { formatDate, trendTone } from "@shared/format";
import { LAB_CATEGORY, LAB_FLAG, labFmt, rangeLabel, retestLabel, type LabRow, type Labs } from "@shared/labs";
import { medicalWhen, showMedicalNote } from "@shared/records";
import { getMedical, type LabGoal, type Medical } from "@/lib/medical";
import { openDocument } from "@/lib/signed";
import { today } from "@/lib/dates";
import { LinePlot } from "@/Plot";
import { useToast } from "@/toast";
import { Button, C, Card, Err, Loading, Muted, s } from "@/ui";

const short = (d: string) => formatDate(d, { month: "short", day: "numeric" });
const KIND_COLOR: Record<string, string> = { lab: C.blue, surgery: C.magenta };

// Medical, as /life/health/medical: bloodwork across every panel and the record of what happened to the body.
export default function MedicalScreen() {
  const [data, setData] = useState<Medical | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await getMedical());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const open = (id: string) => openDocument(id).catch((e) => setError(e instanceof Error ? e.message : String(e)));

  return (
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={load} />}>
      <Stack.Screen options={{ title: "Medical", headerBackTitle: "Back" }} />
      <Text style={s.title}>Medical</Text>
      <Text style={{ color: C.muted, fontSize: 14, marginBottom: 12 }}>Bloodwork across every panel, and the record of what happened to the body</Text>
      {error ? <Err msg={error} /> : null}
      {!data && loading ? <Loading /> : null}

      {data ? (
        <>
          <Card title="Bloodwork">
            <Bloodwork labs={data.labs} goals={data.goals} onOpen={open} />
          </Card>


          <Card title="Medical record">
            {data.records.length === 0 ? (
              <Muted>No records yet.</Muted>
            ) : (
              data.records.map((r) => {
                const doc = data.docByRecord.get(r.id);
                return (
                  <View key={r.id} style={{ borderLeftWidth: 2, borderLeftColor: C.line, paddingLeft: 12, paddingBottom: 12 }}>
                    <Text style={{ color: C.muted, fontSize: 12 }}>{medicalWhen(r)}</Text>
                    <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
                      <Text style={{ color: C.navy, fontSize: 15, fontWeight: "700", flex: 1 }}>{r.title}</Text>
                      <Text style={{ color: KIND_COLOR[r.kind] ?? C.muted, fontSize: 12, fontWeight: "600", flexShrink: 0, marginTop: 2 }}>{r.kind}</Text>
                    </View>
                    {showMedicalNote(r.notes) ? <Text style={{ color: C.text, fontSize: 13, marginTop: 2 }}>{r.notes}</Text> : null}
                    {doc ? (
                      <Pressable onPress={() => open(doc)} style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, alignSelf: "flex-start" }}>
                        <Text style={{ color: C.blue, fontSize: 13, fontWeight: "600" }}>Document</Text>
                        <Ionicons name="chevron-forward" size={14} color={C.blue} />
                      </Pressable>
                    ) : null}
                  </View>
                );
              })
            )}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}


// The latest blood panel, as the web's Bloodwork: one row per marker read
// against its range, the goal where one is set, the change since the last
// panel; the trends across panels; the whole report, grouped and flagged.
function Bloodwork({ labs, goals, onOpen }: { labs: Labs; goals: LabGoal[]; onOpen: (id: string) => void }) {
  const [full, setFull] = useState(false);
  if (!labs.panelDate) return <Muted>No lab results yet.</Muted>;
  const out = labs.readings.filter((r) => r.band === "out").length;
  const due = retestLabel(labs.retest, today(), short);
  const multi = labs.readings.filter((r) => r.series.length >= 2);
  const flagged = labs.rows.filter((r) => r.flag !== "normal").length;

  return (
    <View>
      <Text style={{ color: C.muted, fontSize: 13 }}>
        Panel of {formatDate(labs.panelDate)} · {out} of {labs.readings.length} out of range
      </Text>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center", marginTop: 2, marginBottom: 6 }}>
        {due ? <Text style={{ color: due === "Retest overdue" ? C.magenta : C.muted, fontSize: 13, flex: 1 }} numberOfLines={2}>{due}</Text> : <View style={{ flex: 1 }} />}
        {labs.report ? (
          <Pressable onPress={() => onOpen(labs.report!.id)} style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 }}>
            <Text style={{ color: C.blue, fontSize: 13, fontWeight: "700" }}>Report</Text>
            <Ionicons name="chevron-forward" size={14} color={C.blue} />
          </Pressable>
        ) : null}
      </View>

      {labs.readings.map((r) => {
        const goal = goals.find((g) => g.metricSlug === r.metric.slug);
        const v = r.latest;
        const delta = v && r.previous ? v.value - r.previous.value : null;
        const tone = delta === null ? null : trendTone(delta, r.metric.direction);
        const range = rangeLabel(r.metric);
        return (
          <View key={r.metric.id} style={{ paddingVertical: 9, borderTopWidth: 0.5, borderTopColor: C.line, borderLeftWidth: 3, borderLeftColor: r.band === "out" ? C.magenta : r.band === "in" ? C.mint : C.line, paddingLeft: 10 }}>
            <View style={{ flexDirection: "row", gap: 10, alignItems: "baseline" }}>
              <Text style={{ color: C.navy, fontSize: 15, fontWeight: "700", flex: 1 }} numberOfLines={2}>{r.metric.name}</Text>
              <Text style={{ color: C.navy, fontSize: 17, fontWeight: "800", flexShrink: 0 }}>
                {v ? labFmt(v.value) : "–"}
                {v && r.metric.unit ? <Text style={{ color: C.muted, fontSize: 12, fontWeight: "600" }}> {r.metric.unit}</Text> : null}
              </Text>
            </View>
            <Text style={{ color: r.band === "out" ? C.magenta : C.muted, fontSize: 12 }}>
              {r.band === "out" ? "Out of range" : r.band === "in" ? "In range" : "No reading"}
              {range ? ` · ${range}` : ""}
            </Text>
            {goal && v ? <Text style={{ color: C.text, fontSize: 12 }}>Goal {labFmt(goal.target)} · {labFmt(Math.abs(v.value - goal.target))} to go</Text> : null}
            {delta !== null && r.previous ? (
              <Text style={{ color: tone === "better" ? C.blue : tone === "worse" ? C.magenta : C.muted, fontSize: 12 }}>
                {delta > 0 ? "▲" : delta < 0 ? "▼" : "="} {labFmt(Math.abs(delta))} since {formatDate(r.previous.date, { month: "short", year: "numeric" })}
              </Text>
            ) : null}
            {r.metric.ref_note ? <Text style={{ color: C.muted, fontSize: 12, fontStyle: "italic" }}>{r.metric.ref_note}</Text> : null}
          </View>
        );
      })}

      {multi.length ? (
        <View style={{ marginTop: 12 }}>
          <Text style={{ color: C.muted, fontSize: 12, fontWeight: "700", marginBottom: 6 }}>
            Across {labs.panelDates.length} panels, {formatDate(labs.panelDates[labs.panelDates.length - 1], { month: "short", year: "numeric" })} to {formatDate(labs.panelDates[0], { month: "short", year: "numeric" })}
          </Text>
          {multi.map((r) => {
            const goal = goals.find((g) => g.metricSlug === r.metric.slug);
            return (
              <View key={r.metric.id} style={{ marginBottom: 12 }}>
                <Text style={{ color: C.navy, fontSize: 13, fontWeight: "700", marginBottom: 4 }} numberOfLines={1}>
                  {r.metric.name}
                  {r.metric.unit ? <Text style={{ color: C.muted, fontWeight: "400" }}> · {r.metric.unit}</Text> : null}
                </Text>
                <LinePlot points={r.series.map((p) => ({ x: formatDate(p.date, { month: "short", year: "2-digit" }), value: p.value }))} target={goal?.target ?? null} zero height={70} />
              </View>
            );
          })}
        </View>
      ) : null}

      {labs.rows.length ? (
        <View style={{ marginTop: 6 }}>
          <Pressable onPress={() => setFull(!full)} accessibilityState={{ expanded: full }} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 }}>
            <Ionicons name={full ? "chevron-down" : "chevron-forward"} size={16} color={C.blue} />
            <Text style={{ color: C.blue, fontSize: 14, fontWeight: "700", flex: 1 }} numberOfLines={2}>
              Full panel · {labs.rows.length} results · {flagged} flagged
            </Text>
          </Pressable>
          {full ? <FullPanel rows={labs.rows} /> : null}
        </View>
      ) : null}
    </View>
  );
}

function FullPanel({ rows }: { rows: LabRow[] }) {
  const groups: { key: string; rows: LabRow[] }[] = [];
  for (const r of rows) {
    if (groups[groups.length - 1]?.key !== r.category) groups.push({ key: r.category, rows: [] });
    groups[groups.length - 1].rows.push(r);
  }
  return (
    <View>
      {groups.map((g) => (
        <View key={g.key} style={{ marginTop: 10 }}>
          <Text style={{ color: C.navy, fontSize: 13, fontWeight: "800", marginBottom: 2 }}>{LAB_CATEGORY[g.key] ?? g.key}</Text>
          {g.rows.map((r) => {
            const flag = r.flag !== "normal";
            const value = `${r.value !== null ? labFmt(Number(r.value)) : ""}${r.value !== null && r.value_text ? " · " : ""}${r.value_text ?? ""}${r.unit ? ` ${r.unit}` : ""}`;
            return (
              <View key={r.id} style={{ paddingVertical: 5, borderTopWidth: 0.5, borderTopColor: C.line, backgroundColor: flag ? C.magentaSoft : undefined }}>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Text style={{ color: C.text, fontSize: 13, flex: 1 }} numberOfLines={2}>{r.analyte}</Text>
                  <Text style={{ color: C.navy, fontSize: 13, fontWeight: "700", flexShrink: 0, maxWidth: "45%", textAlign: "right" }} numberOfLines={2}>{value}</Text>
                </View>
                {r.ref_text || flag ? (
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <Text style={{ color: C.muted, fontSize: 11, flex: 1 }} numberOfLines={2}>{r.ref_text ?? ""}</Text>
                    {flag ? <Text style={{ color: C.magenta, fontSize: 11, fontWeight: "700", flexShrink: 0 }}>{LAB_FLAG[r.flag]}</Text> : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
