// Marketing, against the same rows as /life/marketing: posts, campaigns,
// post_pillars, post_audit, brands and brand_profiles, read and written
// directly under RLS as the web's server actions do. A post's workflow (save,
// approve, schedule, publish and the rest) goes through the site
// (/api/life/marketing/posts/[id]), which runs the same publish gate as the web.
import { supabase } from "@/auth/supabase";
import { api } from "@/lib/api";
import { BRAND, CAMPAIGN_STATUSES, slugify, type CampaignStatus, type PostStatus } from "@shared/marketing";

export { BRAND, CAMPAIGN_STATUSES, ictDate, POST_STATUSES, STATUS_LABEL, type CampaignStatus, type PostStatus } from "@shared/marketing";

export type PostListRow = { id: string; title: string; status: PostStatus; scheduled_for: string | null; published_at: string | null; updated_at?: string };
export type Campaign = { id: string; name: string; goal: string | null; pillar_id: string | null; starts_on: string | null; ends_on: string | null; status: CampaignStatus; notes: string | null };
export type Pillar = { id: string; name: string };
export type Post = {
  id: string;
  brand_id: string;
  campaign_id: string | null;
  pillar_id: string | null;
  status: PostStatus;
  slug: string;
  title: string;
  title_tag: string | null;
  meta_description: string | null;
  excerpt: string | null;
  primary_keyword: string | null;
  body_md: string;
  tags: string[];
  hero_image_url: string | null;
  og_image_url: string | null;
  featured: boolean;
  scheduled_for: string | null;
  published_at: string | null;
};
export type Audit = { id: string; actor: string; action: string; reason: string | null; created_at: string };
export type GateCheck = { key: string; label: string; ok: boolean; detail?: string };
export type Gate = { checks: GateCheck[]; ready: boolean; approvedHere: boolean; firstDate: string };

const check = <T,>(r: { data: T; error: { message: string; code?: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

export const STATUS_TONE: Record<PostStatus, "gray" | "navy" | "blue" | "mint" | "magenta"> = {
  idea: "gray",
  drafted: "blue",
  approved: "magenta",
  scheduled: "navy",
  published: "mint",
  skipped: "gray",
};

export async function loadOverview(): Promise<{ posts: PostListRow[]; campaigns: Campaign[] }> {
  const db = supabase();
  const [posts, campaigns] = await Promise.all([
    db.from("posts").select("id, title, status, scheduled_for, published_at, updated_at").order("updated_at", { ascending: false }),
    db.from("campaigns").select("id, name, goal, pillar_id, starts_on, ends_on, status, notes").eq("status", "active").order("starts_on"),
  ]);
  return { posts: (check(posts) ?? []) as PostListRow[], campaigns: (check(campaigns) ?? []) as Campaign[] };
}

export async function loadPostList(): Promise<PostListRow[]> {
  return (check(await supabase().from("posts").select("id, title, status, scheduled_for, published_at").order("updated_at", { ascending: false })) ?? []) as PostListRow[];
}

export async function loadPillars(): Promise<Pillar[]> {
  return (check(await supabase().from("post_pillars").select("id, name").order("sort")) ?? []) as Pillar[];
}

export async function loadCampaigns(): Promise<{ campaigns: (Campaign & { posts: number })[]; pillars: Pillar[] }> {
  const [c, pillars] = await Promise.all([
    supabase().from("campaigns").select("id, name, goal, pillar_id, starts_on, ends_on, status, notes, posts(id)").order("starts_on", { ascending: false, nullsFirst: false }),
    loadPillars(),
  ]);
  const rows = (check(c) ?? []) as (Campaign & { posts: unknown[] })[];
  return { campaigns: rows.map((r) => ({ ...r, posts: r.posts.length })), pillars };
}

export async function loadCampaign(id: string): Promise<{ campaign: Campaign | null; posts: PostListRow[]; pillars: Pillar[] }> {
  const db = supabase();
  const [c, posts, pillars] = await Promise.all([
    db.from("campaigns").select("id, name, goal, pillar_id, starts_on, ends_on, status, notes").eq("id", id).maybeSingle(),
    db.from("posts").select("id, title, status, scheduled_for, published_at").eq("campaign_id", id).order("created_at"),
    loadPillars(),
  ]);
  return { campaign: check(c) as Campaign | null, posts: (check(posts) ?? []) as PostListRow[], pillars };
}

async function brandId(): Promise<string> {
  const row = check(await supabase().from("brands").select("id").eq("slug", BRAND).single()) as { id: string };
  return row.id;
}

// As the web's createPost: an idea, its slug from the title.
export async function createPost(title: string, campaignId: string | null): Promise<string> {
  const t = title.trim();
  if (!t) throw new Error("Missing title");
  const slug = slugify(t);
  if (!slug) throw new Error("The title needs at least one letter or number");
  const { data, error } = await supabase()
    .from("posts")
    .insert({ brand_id: await brandId(), title: t, slug, status: "idea", campaign_id: campaignId })
    .select("id")
    .single();
  if (error) throw new Error(error.code === "23505" ? "A post with that title already exists" : error.message);
  return (data as { id: string }).id;
}

export type CampaignFields = { name: string; goal: string; pillar_id: string; starts_on: string; ends_on: string; status: CampaignStatus; notes: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// As the web's campaignFields: empty strings become null.
function campaignRow(f: CampaignFields) {
  const name = f.name.trim();
  if (!name) throw new Error("Missing name");
  if (!CAMPAIGN_STATUSES.includes(f.status)) throw new Error("Unknown campaign status");
  const opt = (v: string) => (v.trim() === "" ? null : v.trim());
  for (const d of [f.starts_on, f.ends_on]) if (opt(d) && !DATE.test(d.trim())) throw new Error("Dates are YYYY-MM-DD");
  return { name, goal: opt(f.goal), pillar_id: opt(f.pillar_id), starts_on: opt(f.starts_on), ends_on: opt(f.ends_on), status: f.status, notes: opt(f.notes) };
}

export async function createCampaign(f: CampaignFields): Promise<string> {
  const row = campaignRow(f);
  const data = check(await supabase().from("campaigns").insert({ ...row, brand_id: await brandId() }).select("id").single()) as { id: string };
  return data.id;
}

export async function saveCampaign(id: string, f: CampaignFields): Promise<void> {
  check(await supabase().from("campaigns").update(campaignRow(f)).eq("id", id));
}

export type BrandProfile = { brand_id: string; name: string; voice: string; audience: string; rules: string; banned_words: string };

export async function loadBrand(): Promise<BrandProfile> {
  const brand = check(await supabase().from("brands").select("id, name").eq("slug", BRAND).single()) as { id: string; name: string };
  const p = check(await supabase().from("brand_profiles").select("voice, audience, rules, banned_words").eq("brand_id", brand.id).maybeSingle()) as
    | { voice: string | null; audience: string | null; rules: string | null; banned_words: string[] | null }
    | null;
  return { brand_id: brand.id, name: brand.name, voice: p?.voice ?? "", audience: p?.audience ?? "", rules: p?.rules ?? "", banned_words: (p?.banned_words ?? []).join("\n") };
}

export async function saveBrand(p: BrandProfile): Promise<void> {
  const opt = (v: string) => (v.trim() === "" ? null : v.trim());
  check(
    await supabase().from("brand_profiles").upsert({
      brand_id: p.brand_id,
      voice: opt(p.voice),
      audience: opt(p.audience),
      rules: opt(p.rules),
      banned_words: p.banned_words.split("\n").map((w) => w.trim()).filter(Boolean),
    })
  );
}

const POST_COLS = "id, brand_id, campaign_id, pillar_id, status, slug, title, title_tag, meta_description, excerpt, primary_keyword, body_md, tags, hero_image_url, og_image_url, featured, scheduled_for, published_at";

export async function loadPost(id: string): Promise<{ post: Post; pillars: Pillar[]; campaigns: Pillar[]; audit: Audit[]; gate: Gate } | null> {
  const db = supabase();
  const post = check(await db.from("posts").select(POST_COLS).eq("id", id).maybeSingle()) as Post | null;
  if (!post) return null;
  const [pillars, campaigns, audit, gate] = await Promise.all([
    db.from("post_pillars").select("id, name").eq("brand_id", post.brand_id).order("sort"),
    db.from("campaigns").select("id, name").eq("brand_id", post.brand_id).order("created_at", { ascending: false }),
    db.from("post_audit").select("id, actor, action, reason, created_at").eq("post_id", id).order("created_at", { ascending: false }).limit(8),
    postAction<Gate>(id, { action: "gate" }),
  ]);
  return { post, pillars: (check(pillars) ?? []) as Pillar[], campaigns: (check(campaigns) ?? []) as Pillar[], audit: (check(audit) ?? []) as Audit[], gate };
}

type Action =
  | { action: "gate" }
  | { action: "save"; fields: Record<string, string | boolean> }
  | { action: "stage"; stage: "idea" | "drafted" | "skipped" }
  | { action: "approve" | "unschedule" | "unpublish" | "publish" }
  | { action: "schedule"; date: string };

export const postAction = <T = { ok: true; url?: string; verified?: boolean }>(id: string, body: Action) => api<T>(`/api/life/marketing/posts/${id}`, body);
