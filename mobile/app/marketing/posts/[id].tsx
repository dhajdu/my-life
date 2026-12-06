import { useCallback, useState } from "react";
import { Alert, Image, Switch, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { addDays } from "@/lib/dates";
import { SITE_URL } from "@/lib/config";
import { ictDate, loadPost, postAction, type Post } from "@/lib/marketing";
import { shortDate, StatusChip } from "@/business/marketing";
import { useToast } from "@/toast";
import { b, errText, Field, Input, Line, Page, Select, TextField, useLoad } from "@/business/ui";
import { Button, C, Card, Err, Loading, Muted } from "@/ui";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Form = {
  title: string; slug: string; title_tag: string; meta_description: string; excerpt: string; body_md: string;
  hero_image_url: string; og_image_url: string; pillar_id: string; campaign_id: string; primary_keyword: string; tags: string; featured: boolean;
};

const formOf = (p: Post): Form => ({
  title: p.title, slug: p.slug, title_tag: p.title_tag ?? "", meta_description: p.meta_description ?? "", excerpt: p.excerpt ?? "", body_md: p.body_md,
  hero_image_url: p.hero_image_url ?? "", og_image_url: p.og_image_url ?? "", pillar_id: p.pillar_id ?? "", campaign_id: p.campaign_id ?? "",
  primary_keyword: p.primary_keyword ?? "", tags: p.tags.join(", "), featured: p.featured,
});

// /marketing/posts/[id]: edit a post, move it through the workflow (draft,
// approve, schedule or reschedule, publish, unpublish, skip), with the publish
// gate and the history, as on the web. Every workflow step and the save go
// through the site, which runs the same gate. Each field reads first and saves
// on its own (the whole post is sent, as before); a toast confirms each step.
export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const valid = !!id && UUID.test(id);
  const { data, loaded, error, refreshing, refresh } = useLoad(useCallback(() => (valid ? loadPost(id) : Promise.resolve(null)), [id, valid]));
  const toast = useToast();
  const [seen, setSeen] = useState<Post | null>(null);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [actError, setActError] = useState<string | null>(null);

  if (data && data.post !== seen) {
    setSeen(data.post);
    setDate(data.post.scheduled_for ? ictDate(data.post.scheduled_for) : data.gate.firstDate);
  }
  const f = data ? formOf(data.post) : null;

  const run = async (what: string, fn: () => Promise<string | void>) => {
    setBusy(what);
    setActError(null);
    try {
      const msg = await fn();
      if (msg) toast(msg);
      refresh();
    } catch (e) {
      setActError(errText(e));
    } finally {
      setBusy(null);
    }
  };

  if (!valid || (loaded && data === null)) return <Page title="Post"><Muted>This post was not found.</Muted></Page>;
  const p = data?.post;
  const g = data?.gate;
  const live = p?.status === "published";

  // One field changed, the whole form sent, as the web's Save.
  const saveForm = async (patch: Partial<Form>) => {
    if (!p || !f) return;
    const n = { ...f, ...patch };
    const meta = { pillar_id: n.pillar_id, campaign_id: n.campaign_id, primary_keyword: n.primary_keyword, tags: n.tags, featured: n.featured };
    // A live post's content is locked: only the pillar, campaign, keyword and tags are sent, as on the web.
    const fields = live ? meta : { ...meta, title: n.title, slug: n.slug, title_tag: n.title_tag, meta_description: n.meta_description, excerpt: n.excerpt, body_md: n.body_md, hero_image_url: n.hero_image_url, og_image_url: n.og_image_url };
    await postAction(p.id, { action: "save", fields });
    refresh();
  };
  // Pickers and the switch save as you change them, with Undo.
  const pick = (patch: Partial<Form>, undo: Partial<Form>) =>
    run("save", async () => {
      await saveForm(patch);
      toast({ text: "Saved", undo: () => saveForm(undo).catch((e) => setActError(errText(e))) });
    });
  const text = (key: keyof Form, label: string, o: { multiline?: boolean; lines?: number; minLines?: number; maxLength?: number; mono?: boolean; meta?: boolean } = {}) => (
    <Field label={label}>
      <TextField
        label={label.replace(/ \(.*\)$/, "")}
        value={String(f?.[key] ?? "")}
        multiline={o.multiline ?? false}
        lines={o.lines}
        minLines={o.minLines}
        maxLength={o.maxLength}
        mono={o.mono}
        locked={live && !o.meta}
        onSave={(v) => saveForm({ [key]: v })}
      />
    </Field>
  );

  const step = (what: string, body: Parameters<typeof postAction>[1], done: string) => () => run(what, async () => {
    if (!p) return;
    await postAction(p.id, body);
    return done;
  });

  const publish = () =>
    Alert.alert("Publish now?", "The post goes live on the blog straight away.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Publish",
        onPress: () => run("publish", async () => {
          if (!p) return;
          const r = await postAction<{ ok: true; url: string; verified: boolean }>(p.id, { action: "publish" });
          return r.verified ? "Published. The live page responded." : "Published, but the live page did not respond yet. Check it in a minute.";
        }),
      },
    ]);

  const unpublish = () =>
    Alert.alert("Unpublish this post?", "It comes off the blog and goes back to drafted, so you can edit it.", [
      { text: "Cancel", style: "cancel" },
      { text: "Unpublish", style: "destructive", onPress: step("unpublish", { action: "unpublish" }, "Unpublished. It is back to drafted") },
    ]);

  const skip = () =>
    Alert.alert("Skip this post?", "It leaves the workflow. Restore brings it back as an idea.", [
      { text: "Cancel", style: "cancel" },
      { text: "Skip", style: "destructive", onPress: step("skipped", { action: "stage", stage: "skipped" }, "Skipped") },
    ]);

  const dis = !!busy;
  const btn = (label: string, onPress: () => void, kind: "solid" | "outline" = "outline", disabled = dis) => <Button key={label} label={busy && label === busyLabel(busy) ? "Working…" : label} kind={kind} onPress={onPress} disabled={disabled} />;
  // A publish date from tomorrow on (Vietnam time); − and + step a day.
  const dateRow = (label: string) => (
    <View style={{ marginTop: 10 }}>
      <Text style={b.label}>PUBLISH DATE (8AM VIETNAM TIME)</Text>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <View style={{ width: 48 }}><Button label="−" kind="outline" onPress={() => setDate((d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) && g && addDays(d, -1) >= g.firstDate ? addDays(d, -1) : d))} disabled={dis} /></View>
        <View style={{ flex: 1 }}><Input value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" maxLength={10} style={{ textAlign: "center", marginTop: 8 }} /></View>
        <View style={{ width: 48 }}><Button label="+" kind="outline" onPress={() => setDate((d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? addDays(d, 1) : d))} disabled={dis} /></View>
      </View>
      {btn(label, step("schedule", { action: "schedule", date }, `Scheduled for ${date}, 8am Vietnam time.`), "solid")}
    </View>
  );

  return (
    <Page title={p?.title ?? "Post"} eyebrow="Post" refreshing={refreshing} onRefresh={refresh}>
      {error ? <Err msg={error} /> : null}
      {!data && !error ? <Loading /> : null}
      {p && g && f ? (
        <>
          <Card title="Status" right={<StatusChip status={p.status} />}>
            {p.scheduled_for ? <Muted>Scheduled for {shortDate(p.scheduled_for, true)}, 8am</Muted> : null}
            {live && p.published_at ? <Muted>Published {shortDate(p.published_at, true)}</Muted> : null}
            {actError ? <Err msg={actError} /> : null}
            {p.status === "idea" ? btn("Mark as drafted", step("drafted", { action: "stage", stage: "drafted" }, "Marked as drafted"), "solid") : null}
            {p.status === "drafted" ? btn("Approve this version", step("approve", { action: "approve" }, "Approved"), "solid", dis || !g.ready) : null}
            {p.status === "drafted" && !g.ready ? <Text style={[b.muted, { marginTop: 4 }]}>The publish gate below must pass first.</Text> : null}
            {g.approvedHere ? btn("Publish now", publish, "solid") : null}
            {p.status === "approved" && g.approvedHere ? dateRow("Schedule") : null}
            {p.status === "scheduled" && g.approvedHere ? dateRow("Reschedule") : null}
            {p.status === "scheduled" ? btn("Unschedule", step("unschedule", { action: "unschedule" }, "Unscheduled. It stays approved")) : null}
            {p.status === "drafted" || p.status === "approved" || p.status === "scheduled" ? btn("Back to idea", step("idea", { action: "stage", stage: "idea" }, "Back to idea")) : null}
            {p.status !== "published" && p.status !== "skipped" ? btn("Skip", skip) : null}
            {p.status === "skipped" ? btn("Restore", step("idea", { action: "stage", stage: "idea" }, "Restored as an idea")) : null}
            {live ? btn("Unpublish to edit", unpublish) : null}
            {live ? btn("View live page", () => WebBrowser.openBrowserAsync(`${SITE_URL}/blog/${p.slug}`, { controlsColor: C.blue }).catch(() => undefined), "outline", false) : null}
          </Card>

          <Card title="Publish gate">
            {g.checks.map((c) => (
              <View key={c.key} style={{ flexDirection: "row", gap: 10, paddingVertical: 4, alignItems: "flex-start" }}>
                <Text style={{ flex: 1, color: c.ok ? C.navy : C.magenta, fontWeight: c.ok ? "400" : "700", fontSize: 14 }}>{c.ok ? "✓" : "✗"} {c.label}</Text>
                {c.detail ? <Text style={[b.muted, { fontSize: 12, maxWidth: "45%", textAlign: "right", flexShrink: 0 }]} numberOfLines={3}>{c.detail}</Text> : null}
              </View>
            ))}
          </Card>

          <Card title="Post">
            {live ? <Text style={[b.muted, { marginBottom: 10 }]}>This post is live, so its content is locked. Unpublish it to edit the words, slug or images.</Text> : null}
            {text("title", "Title", { maxLength: 200 })}
            {text("slug", "Slug", { maxLength: 200 })}
            {text("title_tag", `Title tag (${f.title_tag.length}/60)`, { maxLength: 60 })}
            {text("meta_description", "Meta description", { multiline: true })}
            {text("excerpt", "Excerpt", { multiline: true })}
            {text("body_md", "Body (markdown, inline HTML allowed)", { multiline: true, lines: 12, minLines: 6, mono: true })}
            {text("hero_image_url", "Hero image URL")}
            {f.hero_image_url && /^https?:\/\//.test(f.hero_image_url) ? <Image source={{ uri: f.hero_image_url }} style={{ width: "100%", aspectRatio: 1.9, borderRadius: 10, marginBottom: 10, backgroundColor: C.bg }} resizeMode="cover" /> : null}
            {text("og_image_url", "Share image URL")}
            <Field label="Pillar">
              <Select value={f.pillar_id} disabled={!!busy} onChange={(pillar_id) => pillar_id !== f.pillar_id && pick({ pillar_id }, { pillar_id: f.pillar_id })} title="Pillar" options={[{ value: "", label: "No pillar" }, ...data.pillars.map((x) => ({ value: x.id, label: x.name }))]} />
            </Field>
            <Field label="Campaign">
              <Select value={f.campaign_id} disabled={!!busy} onChange={(campaign_id) => campaign_id !== f.campaign_id && pick({ campaign_id }, { campaign_id: f.campaign_id })} title="Campaign" options={[{ value: "", label: "No campaign" }, ...data.campaigns.map((x) => ({ value: x.id, label: x.name }))]} />
            </Field>
            {text("primary_keyword", "Primary keyword", { meta: true })}
            {text("tags", "Tags, comma separated", { meta: true })}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
              <Text style={{ flex: 1, color: C.text, fontSize: 15 }}>Featured</Text>
              <Switch value={f.featured} disabled={!!busy} onValueChange={(featured) => pick({ featured }, { featured: !featured })} />
            </View>
          </Card>

          <Card title="History">
            {data.audit.length === 0 ? <Muted>No changes recorded yet.</Muted> : null}
            {data.audit.map((a) => (
              <Line key={a.id} k={shortDate(a.created_at, true)}>
                <Text style={{ color: C.text, fontSize: 14 }}>
                  <Text style={{ fontWeight: "700", color: C.navy }}>{a.action.replaceAll("_", " ")}</Text> by {a.actor}
                  {a.reason ? `\n${a.reason}` : ""}
                </Text>
              </Line>
            ))}
          </Card>
        </>
      ) : null}
    </Page>
  );
}

const BUSY_LABEL: Record<string, string> = { drafted: "Mark as drafted", approve: "Approve this version", publish: "Publish now", schedule: "Schedule", unschedule: "Unschedule", unpublish: "Unpublish to edit" };
const busyLabel = (what: string) => BUSY_LABEL[what] ?? "";
