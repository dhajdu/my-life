import { useCallback } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { formatDate } from "@shared/format";
import { EO_LABEL, EO_ORDER, loadUpdates } from "@/lib/eo";
import { Ionicons } from "@expo/vector-icons";
import { b, Page, useLoad } from "@/business/ui";
import { Button, C, Card, Err, Loading, Muted } from "@/ui";

const tone = (v: number | undefined) => (v === undefined ? C.muted : v >= 7 ? C.mintInk : v <= 4 ? C.magenta : C.navy);

// /eo: the forum updates with their five scores, kept apart from the journal.
// Open one to read it or write in it.
export default function Eo() {
  const router = useRouter();
  const { data, error, refreshing, refresh } = useLoad(useCallback(() => loadUpdates(), []));

  return (
    <Page title="Forum" sub="EO forum updates with their scores, kept apart from the journal" refreshing={refreshing} onRefresh={refresh}>
      <Button label="Presentations" kind="outline" onPress={() => router.push("/eo/presentations")} />
      <View style={{ height: 12 }} />
      {error ? <Err msg={error} /> : null}
      {!data && !error ? <Loading /> : null}
      {data && data.length === 0 ? <Card><Muted>No EO updates synced yet.</Muted></Card> : null}
      {data && data.length ? (
        <Card>
          {data.map((u) => (
            <Pressable key={u.id} onPress={() => router.push(`/eo/${u.id}`)} style={({ pressed }) => [b.row, { alignItems: "flex-start" }, pressed && { opacity: 0.5 }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.navy, fontWeight: "700", fontSize: 14 }}>{formatDate(u.entry_date, { month: "short", day: "numeric", year: "numeric" })}</Text>
                <Text style={{ color: C.text, fontSize: 14 }} numberOfLines={2}>
                  {u.title}
                  {u.one_word ? <Text style={{ color: C.muted }}> · {u.one_word}</Text> : null}
                </Text>
              </View>
              {u.scores ? (
                <View style={{ flexDirection: "row", gap: 4, flexShrink: 0 }} accessibilityLabel="Scores">
                  {EO_ORDER.map((slug) => (
                    <Text key={slug} accessibilityLabel={EO_LABEL[slug]} style={{ width: 20, textAlign: "center", fontWeight: "700", fontSize: 13, color: tone(u.scores?.[slug]), fontVariant: ["tabular-nums"] }}>
                      {u.scores?.[slug] ?? "–"}
                    </Text>
                  ))}
                </View>
              ) : null}
              <Ionicons name="chevron-forward" size={16} color={C.muted} style={{ flexShrink: 0, alignSelf: "center" }} />
            </Pressable>
          ))}
        </Card>
      ) : null}
    </Page>
  );
}
