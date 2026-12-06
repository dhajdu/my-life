import { useCallback } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { formatDate } from "@shared/format";
import { createPost, loadOverview, POST_STATUSES, STATUS_LABEL } from "@/lib/marketing";
import { MarketingTabs, PostItem } from "@/business/marketing";
import { AddBox, b, Page, useLoad } from "@/business/ui";
import { C, Card, Err, Loading, Muted, Stat } from "@/ui";

// /marketing: the count at each stage, what is in progress (add an idea here),
// and the active campaigns. As the web's overview.
export default function MarketingOverview() {
  const router = useRouter();
  const { data, error, refreshing, refresh } = useLoad(useCallback(() => loadOverview(), []));

  const posts = data?.posts ?? [];
  const count = (s: (typeof POST_STATUSES)[number]) => posts.filter((p) => p.status === s).length;
  const inFlight = posts.filter((p) => p.status !== "published" && p.status !== "skipped").slice(0, 12);

  return (
    <Page title="Marketing" sub="From idea to live, with no deploy." refreshing={refreshing} onRefresh={refresh}>
      <MarketingTabs active="overview" />
      {error ? <Err msg={error} /> : null}
      {!data && !error ? <Loading /> : null}
      {data ? (
        <>
          <Card>
            {[POST_STATUSES.slice(0, 3), POST_STATUSES.slice(3)].map((row, i) => (
              <View key={i} style={{ flexDirection: "row" }}>
                {row.map((st) => <Stat key={st} label={STATUS_LABEL[st]} value={String(count(st))} />)}
              </View>
            ))}
          </Card>

          <Card title="In progress">
            <AddBox
              label="Add an idea"
              placeholder="A new post idea"
              onAdd={async (title) => {
                const id = await createPost(title, null);
                router.push(`/marketing/posts/${id}`);
              }}
            />
            {inFlight.length === 0 ? <Muted>Nothing in progress.</Muted> : inFlight.map((p) => <PostItem key={p.id} p={p} />)}
          </Card>

          <Card title="Active campaigns">
            {data.campaigns.length === 0 ? <Muted>No active campaigns.</Muted> : null}
            {data.campaigns.map((c) => (
              <Pressable key={c.id} onPress={() => router.push(`/marketing/campaigns/${c.id}`)} style={({ pressed }) => [b.row, pressed && { opacity: 0.5 }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: C.navy, fontSize: 15, fontWeight: "600" }} numberOfLines={2}>{c.name}</Text>
                  {c.goal ? <Text style={b.muted} numberOfLines={3}>{c.goal}</Text> : null}
                  {c.starts_on && c.ends_on ? (
                    <Text style={[b.muted, { fontSize: 12 }]}>{formatDate(c.starts_on, { month: "short", day: "numeric" })} to {formatDate(c.ends_on, { month: "short", day: "numeric" })}</Text>
                  ) : null}
                </View>
                <Ionicons name="chevron-forward" size={16} color={C.muted} style={{ flexShrink: 0 }} />
              </Pressable>
            ))}
          </Card>
        </>
      ) : null}
    </Page>
  );
}
