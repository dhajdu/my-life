import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { formatDate } from "@shared/format";
import { loadPresentations } from "@/lib/eo";
import { Markdown } from "@/Markdown";
import { b, Page, useLoad } from "@/business/ui";
import { C, Card, Err, Loading, Muted } from "@/ui";

// /eo/presentations: each forum presentation once, at its latest version,
// with when it was first given and how often it was carried. Tap to read.
export default function EoPresentations() {
  const { data, error, refreshing, refresh } = useLoad(useCallback(() => loadPresentations(), []));
  const [open, setOpen] = useState<string | null>(null);

  return (
    <Page title="Presentations" sub={data ? `${data.length} forum presentations, latest version of each` : undefined} refreshing={refreshing} onRefresh={refresh}>
      {error ? <Err msg={error} /> : null}
      {!data && !error ? <Loading /> : null}
      {data && data.length === 0 ? <Card><Muted>No presentations synced yet.</Muted></Card> : null}
      {data && data.length ? (
        <Card>
          {data.map(({ latest, dates }) => {
            const on = open === latest.id;
            return (
              <View key={latest.id}>
                <Pressable onPress={() => setOpen(on ? null : latest.id)} style={({ pressed }) => [b.row, pressed && { opacity: 0.5 }]}>
                  <Text style={b.rowTitle} numberOfLines={2}>{latest.title}</Text>
                  <Text style={b.rowMeta}>
                    {formatDate(dates[dates.length - 1], { month: "short", year: "numeric" })}
                    {dates.length > 1 ? ` · ${dates.length}×` : ""}
                  </Text>
                  <Ionicons name={on ? "chevron-up" : "chevron-down"} size={16} color={C.muted} style={{ flexShrink: 0 }} />
                </Pressable>
                {on ? (
                  <View style={{ paddingVertical: 8 }}>
                    {dates.length > 1 ? <Text style={[b.muted, { fontSize: 12, marginBottom: 4 }]}>Carried {dates.length} times</Text> : null}
                    <Markdown md={latest.body_md} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </Card>
      ) : null}
    </Page>
  );
}
