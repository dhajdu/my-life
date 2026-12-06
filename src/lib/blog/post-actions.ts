import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { addDays, localToday } from '@/lib/life/metrics';
import { audit, checkPost, failures, gatePassed, liveEditRefusal, loadPost, postVersion, revalidateBlog, wordCount, type PostRow } from './publish';

// What the owner can do to one post: save, move between stages, approve,
// schedule, unschedule and unpublish. The /life/marketing server actions and
// the iPhone app's route (/api/life/marketing/posts/[id]) both call these, so
// they cannot disagree. Publishing itself is publishPost in ./publish.

// The editor's fields as sent: a form's entries, or the app's JSON.
export type PostFields = Record<string, unknown>;

function str(f: PostFields, key: string): string | null {
  const v = f[key];
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t === '' ? null : t;
}

const need = (f: PostFields, key: string) => {
  const v = str(f, key);
  if (!v) throw new Error(`Missing ${key}`);
  return v;
};

export async function savePostFields(supabase: SupabaseClient, id: string, f: PostFields) {
  const current = await loadPost(supabase, id);
  // On a live post the content fields are disabled, so the browser does not send
  // them: only the pillar, campaign, keyword and tags are being saved.
  const content = 'title' in f
    ? {
        slug: need(f, 'slug'),
        title: need(f, 'title'),
        title_tag: str(f, 'title_tag'),
        meta_description: str(f, 'meta_description'),
        excerpt: str(f, 'excerpt'),
        body_md: typeof f.body_md === 'string' ? f.body_md : '',
        faqs: current.faqs,
        hero_image_url: str(f, 'hero_image_url'),
        og_image_url: str(f, 'og_image_url'),
      }
    : {
        slug: current.slug,
        title: current.title,
        title_tag: current.title_tag,
        meta_description: current.meta_description,
        excerpt: current.excerpt,
        body_md: current.body_md,
        faqs: current.faqs,
        hero_image_url: current.hero_image_url,
        og_image_url: current.og_image_url,
      };
  const refusal = liveEditRefusal(current, content);
  if (refusal) throw new Error(refusal);

  // An edit to an approved post needs a new approval.
  const stale = (current.status === 'approved' || current.status === 'scheduled') && postVersion(current) !== postVersion(content);
  const { error } = await supabase
    .from('posts')
    .update({
      ...content,
      primary_keyword: str(f, 'primary_keyword'),
      pillar_id: str(f, 'pillar_id'),
      campaign_id: str(f, 'campaign_id'),
      tags: (str(f, 'tags') ?? '').split(',').map((t) => t.trim()).filter(Boolean),
      featured: f.featured === 'on' || f.featured === true,
      read_minutes: Math.max(1, Math.ceil(wordCount(content.body_md) / 200)),
      ...(stale ? { status: 'drafted', approved_version: null, approved_at: null, scheduled_for: null } : {}),
    })
    .eq('id', id);
  if (error) throw new Error(error.code === '23505' ? 'Another post has that slug' : error.message);
  if (stale) await audit(supabase, current, 'owner', 'approval_cleared_by_edit');
  if (current.status === 'published') revalidateBlog(current.slug);
}

export async function setPostStage(supabase: SupabaseClient, id: string, stage: string) {
  if (stage !== 'idea' && stage !== 'drafted' && stage !== 'skipped') throw new Error('Unknown stage');
  const p = await loadPost(supabase, id);
  if (p.status === 'published') throw new Error('Unpublish this post first');
  const { error } = await supabase.from('posts').update({ status: stage, approved_version: null, approved_at: null, scheduled_for: null }).eq('id', id);
  if (error) throw new Error(error.message);
  await audit(supabase, p, 'owner', `move_to_${stage}`);
}

export async function approvePostVersion(supabase: SupabaseClient, id: string) {
  const p = await loadPost(supabase, id);
  if (p.status !== 'drafted') throw new Error('Only a drafted post can be approved');
  const checks = await checkPost(supabase, p);
  if (!gatePassed(checks)) throw new Error(`Not ready: ${failures(checks).join('; ')}`);
  const version = postVersion(p);
  const { error } = await supabase.from('posts').update({ status: 'approved', approved_version: version, approved_at: new Date().toISOString() }).eq('id', id).eq('status', 'drafted');
  if (error) throw new Error(error.message);
  await audit(supabase, p, 'owner', 'approve', version);
}

function assertApprovedVersion(p: PostRow) {
  if (p.status !== 'approved' && p.status !== 'scheduled') throw new Error('Approve this post first');
  if (p.approved_version !== postVersion(p)) throw new Error('This post changed after it was approved. Approve this version first.');
}

// The daily run is at 08:00 Vietnam time, so a post goes live that morning.
export async function schedulePostOn(supabase: SupabaseClient, id: string, date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Pick a date');
  if (date < addDays(localToday(), 1)) throw new Error('Pick a date from tomorrow on, or publish now');
  const p = await loadPost(supabase, id);
  assertApprovedVersion(p);
  const { error } = await supabase.from('posts').update({ status: 'scheduled', scheduled_for: `${date}T08:00:00Z` }).eq('id', id);
  if (error) throw new Error(error.message);
  await audit(supabase, p, 'owner', 'schedule', p.approved_version ?? undefined, date);
}

export async function unschedulePostRow(supabase: SupabaseClient, id: string) {
  const p = await loadPost(supabase, id);
  if (p.status !== 'scheduled') throw new Error('This post is not scheduled');
  const { error } = await supabase.from('posts').update({ status: 'approved', scheduled_for: null }).eq('id', id);
  if (error) throw new Error(error.message);
  await audit(supabase, p, 'owner', 'unschedule');
}

export async function unpublishPostRow(supabase: SupabaseClient, id: string) {
  const p = await loadPost(supabase, id);
  if (p.status !== 'published') throw new Error('This post is not published');
  const { error } = await supabase.from('posts').update({ status: 'drafted', approved_version: null, approved_at: null }).eq('id', id).eq('status', 'published');
  if (error) throw new Error(error.message);
  await audit(supabase, p, 'owner', 'unpublish');
  revalidateBlog(p.slug);
}
