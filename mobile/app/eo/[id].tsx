import { useCallback } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { formatDate } from "@shared/format";
import { EO_LABEL, EO_ORDER, loadUpdate } from "@/lib/eo";
import { EoDoc } from "@/business/eo";
import { Page, useLoad } from "@/business/ui";
import { Button, C, Card, Err, Loading, Muted } from "@/ui";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// /eo/[id]: one forum update with its five scores, section by section, and the
// presentations carried that day. Each section has Edit, so the update can be
// written on the phone.
export default function EoUpdate() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const valid = !!id && UUID.test(id);
  const { data, loaded, error, refreshing, refresh } = useLoad(useCallback(() => (valid ? loadUpdate(id) : Promise.resolve(null)), [id, valid]));

  if (!valid || (loaded && !data)) return <Page title="EO update"><Muted>This update was not found.</Muted></Page>;
  const e = data?.entry;
  const hasScores = !!data && Object.keys(data.scores).length > 0;

  return (
    <Page
      title={e?.title ?? "EO update"}
      eyebrow={e ? formatDate(e.entry_date, { weekday: "long", month: "long", day: "numeric", year: "numeric" }) : undefined}
      sub={data?.review?.one_word ? `One word: ${data.review.one_word}` : undefined}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {error ? <Err msg={error} /> : null}
      {!data && !error ? <Loading /> : null}
      {data && e ? (
        <>
          {data.review ? <Button label="The month in the track record" kind="outline" onPress={() => router.push(`/goals/record?month=${data.review!.period}`)} /> : null}
          <View style={{ height: 12 }} />
          {hasScores ? (
            <Card>
              {EO_ORDER.map((slug) => {
                const v = data.scores[slug];
                return (
                  <View key={slug} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 5, gap: 10 }}>
                    <Text style={{ flex: 1, color: C.text, fontSize: 15 }} numberOfLines={1}>{EO_LABEL[slug]}</Text>
                    <Text style={{ flexShrink: 0, color: v !== undefined && v <= 4 ? C.magenta : C.navy, fontWeight: "800", fontSize: 18, fontVariant: ["tabular-nums"] }}>
                      {v ?? "–"}<Text style={{ color: C.muted, fontSize: 12, fontWeight: "600" }}> / 10</Text>
                    </Text>
                  </View>
                );
              })}
            </Card>
          ) : null}

          <EoDoc body={e.body_md} entryId={e.id} skipScores={hasScores} onSaved={refresh} />

          {data.presentations.map((p) => (
            <View key={p.id} style={{ marginTop: 8 }}>
              <Text style={{ color: C.muted, fontSize: 13, fontWeight: "800", letterSpacing: 0.5, marginBottom: 8 }} numberOfLines={2}>🎤 {(p.title || "Presentation").toUpperCase()}</Text>
              <EoDoc body={p.body_md} entryId={p.id} skipTitle onSaved={refresh} />
            </View>
          ))}
        </>
      ) : null}
    </Page>
  );
}
