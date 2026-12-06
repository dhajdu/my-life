import { useCallback } from "react";
import { loadBrand, saveBrand, type BrandProfile } from "@/lib/marketing";
import { MarketingTabs } from "@/business/marketing";
import { Field, Page, TextField, useLoad } from "@/business/ui";
import { Card, Err, Loading } from "@/ui";

// /marketing/brand: how the brand writes (voice, audience, rules, banned
// words). The assistant reads this before it drafts; the publish gate checks
// the banned words. Each part reads first and edits full screen on tap.
export default function Brand() {
  const { data, error, refreshing, refresh } = useLoad(useCallback(() => loadBrand(), []));

  const save = async (patch: Partial<BrandProfile>) => {
    if (!data) return;
    await saveBrand({ ...data, ...patch });
    refresh();
  };
  const field = (key: "voice" | "audience" | "rules" | "banned_words", label: string, minLines: number) => (
    <Field label={label}>
      <TextField label={label} value={data?.[key] ?? ""} placeholder={`No ${label.toLowerCase()} yet`} minLines={minLines} onSave={(v) => save({ [key]: v })} />
    </Field>
  );

  return (
    <Page title="Brand" sub={data ? `How ${data.name} writes. The assistant reads this before it drafts.` : undefined} refreshing={refreshing} onRefresh={refresh}>
      <MarketingTabs active="brand" />
      {error ? <Err msg={error} /> : null}
      {!data && !error ? <Loading /> : null}
      {data ? (
        <Card>
          {field("voice", "Voice", 3)}
          {field("audience", "Audience", 2)}
          {field("rules", "Rules", 3)}
          {field("banned_words", "Banned words, one per line", 3)}
        </Card>
      ) : null}
    </Page>
  );
}
