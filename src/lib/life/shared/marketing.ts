// Marketing constants and pure helpers with no server imports, shared by the
// website (src/lib/blog/marketing.ts and publish.ts re-export them) and the
// iPhone app. The publish gate itself stays on the server (src/lib/blog/publish.ts).

// One brand to start.
export const BRAND = 'me';

// A timestamp as a Vietnam calendar date.
export const ictDate = (ts: string) => new Date(new Date(ts).getTime() + 7 * 3_600_000).toISOString().slice(0, 10);

export const POST_STATUSES = ['idea', 'drafted', 'approved', 'scheduled', 'published', 'skipped'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];
export const STATUS_LABEL: Record<PostStatus, string> = {
  idea: 'Idea',
  drafted: 'Drafted',
  approved: 'Approved',
  scheduled: 'Scheduled',
  published: 'Published',
  skipped: 'Skipped',
};

export const CAMPAIGN_STATUSES = ['idea', 'active', 'done'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const slugify = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
