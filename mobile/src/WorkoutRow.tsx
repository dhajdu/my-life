import { ActionSheetIOS, Pressable, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { formatDate } from "@shared/format";
import { today } from "@/lib/dates";
import { deleteWorkout, KIND_LABEL, KINDS, logWorkout, workoutName, type Kind, type Workout } from "@/lib/training";
import { useToast } from "@/toast";
import { C } from "@/ui";

// Each kind's colour, as the web's chips.
export const KIND_COLOR: Record<Kind, { bg: string; ink: string }> = {
  coach_session: { bg: C.raised, ink: C.navy },
  own_session: { bg: C.blueSoft, ink: C.blue },
  tennis: { bg: C.mintSoft, ink: C.mintInk },
  pickleball: { bg: C.magentaSoft, ink: C.magenta },
  other: { bg: C.raised, ink: C.muted },
};

export function KindChip({ kind }: { kind: Kind }) {
  const c = KIND_COLOR[kind];
  return (
    <View style={{ backgroundColor: c.bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, flexShrink: 0 }}>
      <Text style={{ color: c.ink, fontSize: 12, fontWeight: "700" }} numberOfLines={1}>{KIND_LABEL[kind]}</Text>
    </View>
  );
}

export const workoutMeta = (w: Workout) =>
  [w.duration_min ? `${w.duration_min} min` : null, w.session_rpe ? `RPE ${w.session_rpe}/10` : null].filter(Boolean).join(" · ");

// One session in a list: date, kind, name and length. Tap for the detail.
export function WorkoutRow({ w, onPress }: { w: Workout; onPress: () => void }) {
  const name = w.kind === "tennis" || w.kind === "pickleball" || workoutName(w) === KIND_LABEL[w.kind] ? null : workoutName(w);
  const meta = workoutMeta(w);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.raised }, pressed && { opacity: 0.6 }]}>
      <View style={{ width: 44, alignItems: "center", flexShrink: 0 }}>
        <Text style={{ color: C.muted, fontSize: 11, fontWeight: "600" }}>{formatDate(w.local_date, { weekday: "short" }).toUpperCase()}</Text>
        <Text style={{ color: C.navy, fontSize: 17, fontWeight: "800" }}>{formatDate(w.local_date, { day: "numeric" })}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <KindChip kind={w.kind} />
          {meta ? <Text style={{ color: C.muted, fontSize: 12, flexShrink: 1 }} numberOfLines={1}>{meta}</Text> : null}
        </View>
        {name ? <Text style={{ color: C.text, fontSize: 15, fontWeight: "600" }} numberOfLines={1}>{name}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={C.muted} style={{ flexShrink: 0 }} />
    </Pressable>
  );
}

// "Log a workout": pick the kind from an action sheet, save it for today as a
// manual row, and offer Undo.
export function useLogWorkout(onChange: () => void) {
  const toast = useToast();
  return () =>
    ActionSheetIOS.showActionSheetWithOptions(
      { title: "Log a workout for today", options: [...KINDS.map((k) => KIND_LABEL[k]), "Cancel"], cancelButtonIndex: KINDS.length },
      async (i) => {
        const kind = KINDS[i];
        if (!kind) return;
        try {
          const id = await logWorkout(today(), kind);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          onChange();
          toast({
            text: `${KIND_LABEL[kind]} logged`,
            icon: "barbell",
            undo: async () => {
              await deleteWorkout(id).catch(() => undefined);
              onChange();
            },
          });
        } catch (e) {
          toast({ text: e instanceof Error ? e.message : "Couldn't log it", tone: "error" });
        }
      },
    );
}
