// Marketing's tabs, status chip and post row, as the web's MarketingTabs and PostChip.
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, type Href } from "expo-router";
import { formatDate } from "@shared/format";
import { CAMPAIGN_STATUSES, ictDate, STATUS_LABEL, STATUS_TONE, type Campaign, type CampaignFields, type CampaignStatus, type Pillar, type PostListRow, type PostStatus } from "@/lib/marketing";
import { useToast } from "@/toast";
import { Button, C, Err, Segmented } from "@/ui";
import { b, Chip, errText, Field, Input, Select, TextField } from "./ui";

type Tab = "overview" | "calendar" | "campaigns" | "brand";
const HREF: Record<Tab, Href> = { overview: "/marketing", calendar: "/marketing/calendar", campaigns: "/marketing/campaigns", brand: "/marketing/brand" };

export function MarketingTabs({ active }: { active: Tab }) {
  const router = useRouter();
  return (
    <Segmented<Tab>
      value={active}
      onChange={(t) => t !== active && router.replace(HREF[t])}
      options={[
        { value: "overview", label: "Overview" },
        { value: "calendar", label: "Calendar" },
        { value: "campaigns", label: "Campaigns" },
        { value: "brand", label: "Brand" },
      ]}
    />
  );
}

export const StatusChip = ({ status }: { status: PostStatus }) => <Chip label={STATUS_LABEL[status]} tone={STATUS_TONE[status]} />;

export const shortDate = (ts: string, year = false) => formatDate(ictDate(ts), year ? { month: "short", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" });

const CAMPAIGN_LABEL: Record<CampaignStatus, string> = { idea: "Idea", active: "Active", done: "Done" };

// A campaign's details, as the web's Details form: name, goal and notes read
// first and edit full screen; pillar and status save as you pick them; the two
// dates are short, so they stay inline with a Save button. Every save sends
// the whole campaign, as before, and shows a toast.
export function CampaignDetails({ initial, pillars, onSave }: { initial: CampaignFields; pillars: Pillar[]; onSave: (f: CampaignFields) => Promise<void> }) {
  const toast = useToast();
  const [dates, setDates] = useState({ starts_on: initial.starts_on, ends_on: initial.ends_on });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setDates({ starts_on: initial.starts_on, ends_on: initial.ends_on }), [initial.starts_on, initial.ends_on]);

  const save = (patch: Partial<CampaignFields>) => onSave({ ...initial, ...patch });
  const pick = async (patch: Partial<CampaignFields>, undo: Partial<CampaignFields>, text = "Saved") => {
    setBusy(true);
    setError(null);
    try {
      await save(patch);
      toast({ text, undo: () => save(undo).catch((e) => setError(errText(e))) });
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const datesChanged = dates.starts_on !== initial.starts_on || dates.ends_on !== initial.ends_on;

  return (
    <View>
      <Field label="Name"><TextField label="Name" value={initial.name} multiline={false} maxLength={200} onSave={(name) => save({ name })} /></Field>
      <Field label="Goal"><TextField label="Goal" value={initial.goal} placeholder="What this campaign is for" onSave={(goal) => save({ goal })} /></Field>
      <Field label="Pillar">
        <Select value={initial.pillar_id} disabled={busy} onChange={(pillar_id) => pillar_id !== initial.pillar_id && pick({ pillar_id }, { pillar_id: initial.pillar_id })} title="Pillar" options={[{ value: "", label: "No pillar" }, ...pillars.map((p) => ({ value: p.id, label: p.name }))]} />
      </Field>
      <Field label="Status">
        <Segmented<CampaignStatus> value={initial.status} onChange={(status) => status !== initial.status && !busy && pick({ status }, { status: initial.status }, `Moved to ${CAMPAIGN_LABEL[status]}`)} options={CAMPAIGN_STATUSES.map((v) => ({ value: v, label: CAMPAIGN_LABEL[v] }))} />
      </Field>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Field label="Starts"><Input value={dates.starts_on} onChangeText={(starts_on) => setDates((d) => ({ ...d, starts_on }))} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" maxLength={10} /></Field></View>
        <View style={{ flex: 1 }}><Field label="Ends"><Input value={dates.ends_on} onChangeText={(ends_on) => setDates((d) => ({ ...d, ends_on }))} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" maxLength={10} /></Field></View>
      </View>
      {datesChanged ? <Button label={busy ? "Saving…" : "Save dates"} onPress={() => pick(dates, { starts_on: initial.starts_on, ends_on: initial.ends_on })} disabled={busy} /> : null}
      <Field label="Notes"><TextField label="Notes" value={initial.notes} placeholder="Notes" minLines={4} lines={12} maxLength={20000} onSave={(notes) => save({ notes })} /></Field>
      {error ? <Err msg={error} /> : null}
    </View>
  );
}

export const campaignFields = (c?: Campaign | null): CampaignFields => ({
  name: c?.name ?? "",
  goal: c?.goal ?? "",
  pillar_id: c?.pillar_id ?? "",
  starts_on: c?.starts_on ?? "",
  ends_on: c?.ends_on ?? "",
  status: c?.status ?? "idea",
  notes: c?.notes ?? "",
});

export const CAMPAIGN_STATUS_LABEL = CAMPAIGN_LABEL;

// A post in a list: title, its date (scheduled or published), its status.
export function PostItem({ p, showStatus = true }: { p: PostListRow; showStatus?: boolean }) {
  const router = useRouter();
  const when = p.scheduled_for ?? p.published_at;
  return (
    <Pressable onPress={() => router.push(`/marketing/posts/${p.id}`)} style={({ pressed }) => [b.row, pressed && { opacity: 0.5 }]}>
      <Text style={b.rowTitle} numberOfLines={2}>{p.title}</Text>
      {when ? <Text style={b.rowMeta}>{shortDate(when)}</Text> : null}
      {showStatus ? <StatusChip status={p.status} /> : null}
      <Ionicons name="chevron-forward" size={16} color={C.muted} style={{ flexShrink: 0 }} />
    </Pressable>
  );
}
