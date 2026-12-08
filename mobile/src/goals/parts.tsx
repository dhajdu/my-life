// Shared pieces of the One Thing and Goals screens: the status mark, a goal
// line you can tap to change, and the "set it here" box.
import { useState, type ReactNode } from "react";
import { ActionSheetIOS, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { EditField, Editor } from "@/Editor";
import { useToast } from "@/toast";
import { SafeAreaView } from "react-native-safe-area-context";
import { Backdrop } from "@/neon";
import { C, s } from "@/ui";
import { GOAL_WORD, TRACKS, formatValue, goalStatus, renameGoal, setGoalStatus, type GoalRow, type GoalStatus, type Status, type Track } from "@/lib/goals";

const GLYPH: Record<Status, string> = { hit: "✓", missed: "×", partial: "–", open: "" };
const MARK_BG: Record<Status, string> = { hit: C.mintInk, missed: C.magenta, partial: "#E8A33D", open: "transparent" };

export function StatusMark({ status }: { status: Status }) {
  return (
    <View style={[st.mark, { backgroundColor: MARK_BG[status], borderColor: status === "open" ? C.line : MARK_BG[status] }]}>
      <Text style={st.markText}>{GLYPH[status]}</Text>
    </View>
  );
}

export const TRACK_COLOR: Record<Track, string> = { health: C.mintInk, business: C.blue };

export function TrackHead({ track }: { track: Track }) {
  return <Text style={[st.trackHead, { color: TRACK_COLOR[track] }]}>{TRACKS.find((t) => t.key === track)!.label.toUpperCase()}</Text>;
}

export function Line({ status, text, sub }: { status: Status; text: string; sub?: string }) {
  return (
    <View style={st.line}>
      <StatusMark status={status} />
      <View style={{ flex: 1 }}>
        <Text style={st.lineText}>{text}</Text>
        {sub ? <Text style={st.meta}>{sub}</Text> : null}
      </View>
    </View>
  );
}

const SHORT_STATES: GoalStatus[] = ["open", "behind", "hit", "missed"];
const LONG_STATES: GoalStatus[] = ["open", "behind", "hit"];
export const statesFor = (horizon: GoalRow["horizon"]) => (horizon === "vision" || horizon === "year" ? LONG_STATES : SHORT_STATES);

// A goal: tap for its state, Rename or Remove (as the web's goal card). Each
// change shows a toast with Undo; Rename opens the full-screen editor.
export function GoalItem({ goal, onChanged, onError, showTrack }: { goal: GoalRow; onChanged: () => void; onError: (m: string) => void; showTrack?: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const run = async (fn: () => Promise<void>, after?: () => void) => {
    setBusy(true);
    try {
      await fn();
      after?.();
      onChanged();
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const back = () => run(() => setGoalStatus(goal.id, goal.status));

  const open = () => {
    const states = statesFor(goal.horizon).filter((x) => x !== goal.status);
    const options = [...states.map((x) => GOAL_WORD[x]), "Rename", "Remove", "Cancel"];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: goal.title, message: `Now: ${GOAL_WORD[goal.status]}`, options, destructiveButtonIndex: options.length - 2, cancelButtonIndex: options.length - 1 },
      (i) => {
        if (i < states.length) run(() => setGoalStatus(goal.id, states[i]), () => toast({ text: `Marked ${GOAL_WORD[states[i]]}`, undo: back }));
        else if (i === states.length) setRenaming(true);
        else if (i === states.length + 1) {
          Alert.alert(`Remove "${goal.title}"?`, undefined, [
            { text: "Cancel", style: "cancel" },
            { text: "Remove", style: "destructive", onPress: () => run(() => setGoalStatus(goal.id, "dropped"), () => toast({ text: "Removed", icon: "trash", undo: back })) },
          ]);
        }
      }
    );
  };

  const meta = [
    showTrack ? (goal.track === "health" ? "Health" : "Business") : null,
    goal.focus ? "The one thing" : null,
    goal.area?.name ?? null,
    goal.metric && goal.target_value !== null ? `${goal.metric.name} ${formatValue(Number(goal.target_value), goal.metric.unit)}` : null,
    goal.status !== "open" ? GOAL_WORD[goal.status] : null,
  ].filter(Boolean);

  return (
    <>
      <Pressable onPress={open} disabled={busy} accessibilityRole="button" style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", minHeight: 44 }, (pressed || busy) && { opacity: 0.5 }]}>
        <View style={{ flex: 1 }}>
          <Line status={goalStatus(goal.status)} text={goal.title} sub={meta.join(" · ") || undefined} />
        </View>
        <Ionicons name="chevron-forward" size={16} color={C.muted} style={{ flexShrink: 0 }} />
      </Pressable>
      <Editor
        visible={renaming}
        title="Rename"
        value={goal.title}
        multiline={false}
        maxLength={200}
        onCancel={() => setRenaming(false)}
        onSave={async (v) => {
          if (v.trim() && v.trim() !== goal.title) {
            await renameGoal(goal.id, v.trim());
            toast("Renamed");
            onChanged();
          }
          setRenaming(false);
        }}
      />
    </>
  );
}

// The "set it here" box: dashed until tapped, then the full-screen editor
// with a Set button. Errors from onSet stay in the editor.
export function SetForm({ placeholder, onSet, maxLength = 200 }: { placeholder: string; onSet: (text: string) => Promise<void>; maxLength?: number }) {
  return <EditField value="" placeholder={placeholder} maxLength={maxLength} multiline={false} onSave={onSet} savedText="Set" />;
}

// A pushed screen: the stack header carries the back button, the page its own title.
// `tab`: the page is a tab with no header above it, so it keeps clear of the status bar.
export function Page({ title, eyebrow, sub, refreshing, onRefresh, children, tab }: { title: string; eyebrow?: string; sub?: string; refreshing: boolean; onRefresh: () => void; children: ReactNode; tab?: boolean }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={tab ? ["top"] : []}>
      <Backdrop />
      {tab ? null : <Stack.Screen options={{ title, headerBackTitle: "Back" }} />}
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl tintColor={C.mint} refreshing={refreshing} onRefresh={onRefresh} />}>
        {eyebrow ? <Text style={s.sub}>{eyebrow}</Text> : null}
        <Text style={[s.title, { marginBottom: sub ? 2 : 12 }]}>{title}</Text>
        {sub ? <Text style={[st.muted, { marginBottom: 12 }]}>{sub}</Text> : null}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Chips<T extends string>({ items, value, onChange }: { items: { key: T; label: string }[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <View style={st.chips}>
      {items.map((it) => (
        <Pressable key={it.key} onPress={() => onChange(it.key)} style={[st.chip, value === it.key && st.chipOn]}>
          <Text style={[st.chipText, value === it.key && { color: "#fff" }]}>{it.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <View style={st.section}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
        <Text style={st.sectionTitle}>{title}</Text>
        {sub ? <Text style={st.meta}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
}

export const st = StyleSheet.create({
  mark: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: "center", justifyContent: "center", marginTop: 1 },
  markText: { color: C.onAccent, fontSize: 12, fontWeight: "800" },
  trackHead: { fontSize: 11, fontWeight: "800", letterSpacing: 0.6, marginTop: 6, marginBottom: 2 },
  line: { flexDirection: "row", gap: 10, paddingVertical: 6, alignItems: "flex-start" },
  lineText: { color: C.text, fontSize: 15 },
  meta: { color: C.muted, fontSize: 12, marginTop: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 4 },
  chip: { borderWidth: 1.5, borderColor: C.line, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12, minHeight: 40, justifyContent: "center", backgroundColor: C.raised },
  chipOn: { backgroundColor: C.blue, borderColor: C.blue },
  chipText: { color: C.text, fontSize: 13, fontWeight: "600" },
  section: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, paddingTop: 10, marginTop: 10 },
  sectionTitle: { color: C.navy, fontSize: 15, fontWeight: "800" },
  muted: { color: C.muted, fontSize: 13 },
  link: { color: C.blue, fontSize: 14, fontWeight: "600" },
});
