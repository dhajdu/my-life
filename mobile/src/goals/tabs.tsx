// Ladder | Edit goals | Track record, as the web's GoalsTabs. The ladder is the
// One Thing tab; the other two open over it, so going back to the ladder
// returns to the tab and moving between them swaps in place.
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { C } from "@/ui";

type Key = "ladder" | "goals" | "record";
const TABS: { key: Key; label: string; href: "/one-thing" | "/goals" | "/goals/record" }[] = [
  { key: "ladder", label: "Ladder", href: "/one-thing" },
  { key: "goals", label: "Edit goals", href: "/goals" },
  { key: "record", label: "Track record", href: "/goals/record" },
];

export function GoalsTabs({ active }: { active: Key }) {
  const router = useRouter();
  const go = (t: (typeof TABS)[number]) => {
    if (t.key === active) return;
    if (t.key === "ladder") router.navigate(t.href);
    else if (active === "ladder") router.push(t.href);
    else router.replace(t.href);
  };
  return (
    <View style={{ flexDirection: "row", backgroundColor: C.raised, borderRadius: 999, padding: 3, marginBottom: 12 }}>
      {TABS.map((t) => (
        <Pressable
          key={t.key}
          onPress={() => go(t)}
          style={{ flex: 1, minHeight: 40, justifyContent: "center", paddingVertical: 8, borderRadius: 999, backgroundColor: t.key === active ? C.mint : "transparent", alignItems: "center" }}
        >
          <Text style={{ color: t.key === active ? C.onAccent : C.navy, fontWeight: "700" }}>{t.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
