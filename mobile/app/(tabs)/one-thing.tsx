import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { addDays, today as todayKey } from "@/lib/dates";
import {
  getFocus, getLongGoals, getTripToday, guessTrack, monthName, monthWeeks, periodOf, saveVision, setFocusGoal, setOneThing, short, weekOfMonth, weekStart,
  type Focus, type GoalRow, type Track, type TripNow,
} from "@/lib/goals";
import { GoalItem, Line, Page, Section, SetForm, TrackHead, st } from "@/goals/parts";
import { GoalsTabs } from "@/goals/tabs";
import { EditField, Editor } from "@/Editor";
import { useToast } from "@/toast";
import { C, Card, Err, Loading } from "@/ui";

const TRACK_ORDER: Track[] = ["health", "business"];
const noun = (t: Track) => (t === "health" ? "for my health" : "for the business");

// The One Thing, as /life/one-thing: the ladder from today to five years, two
// tracks per rung, each empty rung set right here; the trip underway; the vision.
export default function OneThing() {
  const router = useRouter();
  const today = todayKey();
  const period = periodOf(today);
  const week = weekStart(today);
  const weeks = monthWeeks(addDays(week, 3).slice(0, 7));
  const [focus, setFocus] = useState<Focus | null>(null);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [trip, setTrip] = useState<TripNow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const today = todayKey();
    const weeks = monthWeeks(addDays(weekStart(today), 3).slice(0, 7));
    try {
      const [f, g, t] = await Promise.all([getFocus(today), getLongGoals(periodOf(today), weeks), getTripToday(today).catch(() => null)]);
      setFocus(f);
      setGoals(g);
      setTrip(t);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const longDate = new Date(`${today}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  const day = focus?.latest?.day;
  const year = today.slice(0, 4);
  const mName = monthName(period);
  const oneThing = focus?.oneThing?.date === today ? focus.oneThing : null;
  const journalMonth = focus?.month && focus.month.month.trim().toLowerCase() === mName.toLowerCase() ? focus.month : null;
  const journalGoals = journalMonth ? (journalMonth.goals.length ? journalMonth.goals : journalMonth.moves) : [];
  const of = (h: GoalRow["horizon"], track: Track, p?: string) => goals.filter((g) => g.horizon === h && g.track === track && (p === undefined || g.period === p));
  const goalLines = (rows: GoalRow[]) => rows.map((g) => <GoalItem key={g.id} goal={g} onChanged={load} onError={setError} />);

  return (
    <Page tab title="The One Thing" eyebrow={longDate} sub={day ? `Day ${day} of the routine` : undefined} refreshing={loading && !!focus} onRefresh={load}>
      <GoalsTabs active="ladder" />
      {error ? <Err msg={error} /> : null}
      {loading && !focus ? <Loading /> : null}

      {focus ? (
        <Card title="The one thing" right={<Text style={st.meta}>Am I living the life I intend to live?</Text>}>
          <Section title="Today" sub={short(today)}>
            {TRACK_ORDER.map((track) => {
              const text = (track === "health" ? oneThing?.health : oneThing?.business) ?? null;
              return (
                <View key={track}>
                  <TrackHead track={track} />
                  <EditField
                    label={`The one thing ${noun(track)} today`}
                    value={text ?? ""}
                    placeholder={`The one thing ${noun(track)} today`}
                    maxLength={300}
                    multiline={false}
                    onSave={(t) => setOneThing(today, track, t).then(load)}
                  />
                </View>
              );
            })}
          </Section>

          <Section title="Weekly" sub={mName}>
            {weeks.map((w) => {
              const no = weekOfMonth(w);
              const journalWeek = journalMonth?.weeks.find((x) => x.week === no) ?? null;
              const when = w === week ? "this week" : `in week ${no}`;
              return (
                <View key={w} style={{ marginBottom: 8, opacity: w < week ? 0.6 : 1, borderLeftWidth: w === week ? 3 : 0, borderLeftColor: C.blue, paddingLeft: w === week ? 8 : 0 }}>
                  <Text style={{ color: C.navy, fontWeight: "700" }}>
                    Week {no} <Text style={st.meta}>{short(w)} to {short(addDays(w, 6))}{w === week ? " · this week" : ""}</Text>
                  </Text>
                  {TRACK_ORDER.map((track) => {
                    const rows = of("week", track, w);
                    return (
                      <View key={track}>
                        <TrackHead track={track} />
                        {rows.length ? goalLines(rows) : journalWeek && guessTrack(journalWeek.text) === track ? (
                          <Line status={journalWeek.status} text={journalWeek.text} />
                        ) : (
                          <SetForm placeholder={`The one thing ${noun(track)} ${when}`} onSet={(t) => setFocusGoal("week", w, track, t).then(load)} />
                        )}
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </Section>

          <Section title="Monthly" sub={mName}>
            {TRACK_ORDER.map((track) => {
              const rows = of("month", track, period);
              const lines = journalGoals.filter((g) => guessTrack(g.text) === track);
              return (
                <View key={track}>
                  <TrackHead track={track} />
                  {rows.length ? goalLines(rows) : lines.length ? (
                    lines.map((g, i) => <Line key={i} status={g.status} text={g.text} />)
                  ) : (
                    <SetForm placeholder={`The one thing ${noun(track)} in ${mName}`} onSet={(t) => setFocusGoal("month", period, track, t).then(load)} />
                  )}
                </View>
              );
            })}
            <Pressable onPress={() => router.push("/goals")} style={link}>
              <Text style={[st.link, { flex: 1 }]}>More goals for {mName}: the goals page</Text>
              <Ionicons name="chevron-forward" size={16} color={C.blue} />
            </Pressable>
          </Section>

          <Section title="Yearly" sub={year}>
            {TRACK_ORDER.map((track) => {
              const rows = of("year", track);
              return (
                <View key={track}>
                  <TrackHead track={track} />
                  {rows.length ? goalLines(rows) : (
                    <Pressable onPress={() => router.push("/goals")} style={link}>
                      <Text style={[st.muted, { flex: 1 }]}>Nothing {noun(track)} yet. <Text style={st.link}>Set it</Text></Text>
                      <Ionicons name="chevron-forward" size={16} color={C.blue} />
                    </Pressable>
                  )}
                </View>
              );
            })}
          </Section>

          <Section title="5 Year Vision" sub={`by ${Number(year) + 5}`}>
            <Text style={focus.vision?.statement ? { color: C.navy, fontSize: 16, fontWeight: "700" } : st.muted}>{focus.vision?.statement || "No vision statement yet."}</Text>
          </Section>
        </Card>
      ) : null}

      {trip ? (
        <Card title="On the road">
          <Text style={{ color: C.navy, fontSize: 16, fontWeight: "700" }}>{trip.title}</Text>
          <Text style={st.meta}>
            {short(trip.start_on)}
            {trip.end_on ? ` to ${short(trip.end_on)}` : ""}
          </Text>
          <Pressable onPress={() => router.navigate("/travel")} style={link}>
            <Text style={[st.link, { flex: 1 }]}>Rest of the trip</Text>
            <Ionicons name="chevron-forward" size={16} color={C.blue} />
          </Pressable>
        </Card>
      ) : null}

      {focus ? <Vision vision={focus.vision} until={Number(year) + 5} onSave={(v) => saveVision(v, today).then(load)} /> : null}
    </Page>
  );
}

// The vision reads first: statement, core values and the picture, each in its
// outlined box; tap one to edit it full screen. Saving writes all three, as before.
function Vision({ vision, until, onSave }: { vision: Focus["vision"]; until: number; onSave: (v: { statement: string; values: string; picture: string }) => Promise<void> }) {
  const toast = useToast();
  const [more, setMore] = useState(false);
  const [editingPicture, setEditingPicture] = useState(false);
  const cur = { statement: vision?.statement ?? "", values: vision?.values.join("\n") ?? "", picture: vision?.picture ?? "" };
  const save = (patch: Partial<typeof cur>) => onSave({ ...cur, ...patch });

  const paragraphs = cur.picture.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const [first, ...rest] = paragraphs;

  return (
    <Card title="The five-year vision" right={<Text style={st.meta}>The end of {until}</Text>}>
      <Text style={label}>Vision statement</Text>
      <EditField label="Vision statement" value={cur.statement} placeholder="Empower growth and belonging" maxLength={200} multiline={false} onSave={(v) => save({ statement: v })} />
      <Text style={label}>Core values, one per line</Text>
      <EditField label="Core values" value={cur.values} placeholder={"Master your mindset\nExecute relentlessly"} minLines={2} onSave={(v) => save({ values: v })} />
      <Text style={label}>The picture of my life at the end of it</Text>
      <Pressable
        onPress={() => setEditingPicture(true)}
        accessibilityRole="button"
        accessibilityLabel="Edit the picture"
        style={({ pressed }) => [box, !first && { borderColor: C.line, borderStyle: "dashed" }, pressed && { backgroundColor: C.raised }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: first ? C.text : C.muted, fontSize: 16, lineHeight: 22 }}>{first ?? "At the end of the five years, this is my life…"}</Text>
          {more ? rest.map((p, i) => <Text key={i} style={{ color: C.text, fontSize: 16, lineHeight: 22, marginTop: 10 }}>{p}</Text>) : null}
        </View>
        <Ionicons name={first ? "create-outline" : "add"} size={18} color={first ? C.muted : C.blue} style={{ marginTop: 2 }} />
      </Pressable>
      {rest.length ? (
        <Pressable onPress={() => setMore(!more)} style={link}>
          <Text style={st.link}>{more ? "Less" : "The whole picture"}</Text>
        </Pressable>
      ) : null}
      <Editor
        visible={editingPicture}
        title="The picture"
        value={cur.picture}
        placeholder="At the end of the five years, this is my life…"
        maxLength={20000}
        onCancel={() => setEditingPicture(false)}
        onSave={async (v) => {
          if (v.trim() !== cur.picture.trim()) {
            await save({ picture: v.trim() });
            toast("Saved");
          }
          setEditingPicture(false);
        }}
      />
    </Card>
  );
}

const box = { flexDirection: "row" as const, alignItems: "flex-start" as const, gap: 8, borderWidth: 1.5, borderColor: C.line2, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, backgroundColor: C.raised, minHeight: 44, marginVertical: 4 };
const link = { flexDirection: "row" as const, alignItems: "center" as const, gap: 6, minHeight: 44 };
const label = { color: C.muted, fontSize: 12, fontWeight: "700" as const, marginTop: 10, marginBottom: 2 };

export { ScreenError as ErrorBoundary } from "@/ScreenError";
