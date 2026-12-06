import { useCallback } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { formatDate } from "@shared/format";
import { createCampaign, loadCampaigns } from "@/lib/marketing";
import { Ionicons } from "@expo/vector-icons";
import { CAMPAIGN_STATUS_LABEL, campaignFields, MarketingTabs } from "@/business/marketing";
import { AddBox, b, Chip, Page, useLoad } from "@/business/ui";
import { C, Card, Err, Loading, Muted } from "@/ui";

const when = (d: string) => formatDate(d, { month: "short", day: "numeric", year: "numeric" });

// /marketing/campaigns: every campaign with its dates and post count, and a
// new one (named here, created as an idea, then opened for the goal, pillar
// and dates).
export default function Campaigns() {
  const router = useRouter();
  const { data, error, refreshing, refresh } = useLoad(useCallback(() => loadCampaigns(), []));

  return (
    <Page title="Campaigns" sub="An idea with a goal and dates that groups its posts." refreshing={refreshing} onRefresh={refresh}>
      <MarketingTabs active="campaigns" />
      {error ? <Err msg={error} /> : null}
      {!data && !error ? <Loading /> : null}
      {data ? (
        <>
          {data.campaigns.length === 0 ? <Card><Muted>No campaigns yet.</Muted></Card> : null}
          {data.campaigns.map((c) => (
            <Pressable key={c.id} onPress={() => router.push(`/marketing/campaigns/${c.id}`)} style={({ pressed }) => [pressed && { opacity: 0.6 }]}>
              <Card>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Text style={{ flex: 1, color: C.navy, fontSize: 16, fontWeight: "700" }} numberOfLines={2}>{c.name}</Text>
                  <Chip label={CAMPAIGN_STATUS_LABEL[c.status] ?? c.status} tone={c.status === "active" ? "mint" : "gray"} />
                  <Ionicons name="chevron-forward" size={16} color={C.muted} style={{ flexShrink: 0 }} />
                </View>
                {c.goal ? <Text style={[b.muted, { marginTop: 4 }]} numberOfLines={4}>{c.goal}</Text> : null}
                <Text style={[b.muted, { fontSize: 12, marginTop: 6 }]}>
                  {c.starts_on && c.ends_on ? `${when(c.starts_on)} to ${when(c.ends_on)} · ` : ""}
                  {c.posts} {c.posts === 1 ? "post" : "posts"}
                </Text>
              </Card>
            </Pressable>
          ))}
          <Card>
            <AddBox
              label="New campaign"
              placeholder="The campaign's name"
              onAdd={async (name) => {
                const id = await createCampaign({ ...campaignFields(), name, status: "idea" });
                router.push(`/marketing/campaigns/${id}`);
              }}
            />
          </Card>
        </>
      ) : null}
    </Page>
  );
}
