import { useCallback } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { createPost, loadCampaign, saveCampaign } from "@/lib/marketing";
import { CampaignDetails, campaignFields, PostItem } from "@/business/marketing";
import { AddBox, Page, useLoad } from "@/business/ui";
import { Card, Err, Loading, Muted } from "@/ui";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// /marketing/campaigns/[id]: the campaign's posts (add one here) and its
// details (name, goal, pillar, status, dates, notes), as on the web.
export default function CampaignScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const valid = !!id && UUID.test(id);
  const { data, error, refreshing, refresh } = useLoad(useCallback(() => (valid ? loadCampaign(id) : Promise.resolve(null)), [id, valid]));

  const c = data?.campaign ?? null;
  if (!valid || (data && !c)) return <Page title="Campaign"><Muted>This campaign was not found.</Muted></Page>;

  return (
    <Page title={c?.name ?? "Campaign"} eyebrow="Campaign" sub={c?.goal ?? undefined} refreshing={refreshing} onRefresh={refresh}>
      {error ? <Err msg={error} /> : null}
      {!data && !error ? <Loading /> : null}
      {data && c ? (
        <>
          <Card title="Posts">
            {data.posts.length === 0 ? <Muted>No posts in this campaign yet.</Muted> : data.posts.map((p) => <PostItem key={p.id} p={p} />)}
            <AddBox
              label="Add a post to this campaign"
              placeholder="The post's title"
              onAdd={async (title) => {
                const postId = await createPost(title, c.id);
                router.push(`/marketing/posts/${postId}`);
              }}
            />
          </Card>

          <Card title="Details">
            <CampaignDetails
              initial={campaignFields(c)}
              pillars={data.pillars}
              onSave={async (f) => {
                await saveCampaign(c.id, f);
                refresh();
              }}
            />
          </Card>
        </>
      ) : null}
    </Page>
  );
}
