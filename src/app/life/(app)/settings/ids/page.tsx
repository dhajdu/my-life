import type { Metadata } from 'next';
import { requireOwner } from '@/lib/life/auth';
import { Card, EmptyState, PageHeader, buttonClass, primaryButtonClass } from '@/components/life/ui';
import { SaveButton } from '@/components/life/SaveButton';
import { deleteIdCard, saveIdCard } from './actions';
import { TYPES, TYPE_LABEL } from './options';

export const metadata: Metadata = { title: 'IDs', robots: { index: false, follow: false } };

type IdCard = {
  id: string;
  id_number: string;
  person: string;
  type: (typeof TYPES)[number];
  image_front_path: string | null;
  image_back_path: string | null;
};

function Fields({ c }: { c?: IdCard }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {c && <input type="hidden" name="id" value={c.id} />}
      <label className="grid gap-1 text-sm">
        <span className="font-semibold text-navy">ID number</span>
        <input name="id_number" defaultValue={c?.id_number ?? ''} autoComplete="off" required />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="font-semibold text-navy">Person</span>
        <input name="person" defaultValue={c?.person ?? 'Me'} autoComplete="off" />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="font-semibold text-navy">Type</span>
        <select name="type" defaultValue={c?.type ?? 'driver_license'}>
          {TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
        </select>
      </label>
      <span className="hidden sm:block" />
      <label className="grid gap-1 text-sm">
        <span className="font-semibold text-navy">{c?.image_front_path ? 'Replace front photo' : 'Front photo'}</span>
        <input type="file" name="front" accept="image/*" />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="font-semibold text-navy">{c?.image_back_path ? 'Replace back photo' : 'Back photo'}</span>
        <input type="file" name="back" accept="image/*" />
      </label>
    </div>
  );
}

function Photo({ src, alt }: { src?: string; alt: string }) {
  if (!src) return <div className="aspect-[1.586] rounded-lg border border-dashed border-gray-300 grid place-items-center text-xs text-muted">{alt}: none</div>;
  return (
    <a href={src} target="_blank" rel="noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
      <img src={src} alt={alt} className="w-full aspect-[1.586] object-cover rounded-lg border border-gray-200" />
    </a>
  );
}

// Settings › IDs: driver licenses, passports and other identity cards, with photos of both sides.
export default async function IdsPage() {
  const { supabase } = await requireOwner();
  const { data } = await supabase.from('id_cards').select('*').order('person').order('type');
  const cards = (data ?? []) as IdCard[];

  const paths = cards.flatMap((c) => [c.image_front_path, c.image_back_path]).filter((p): p is string => !!p);
  const signed = paths.length ? await supabase.storage.from('life-files').createSignedUrls(paths, 3600) : { data: [] };
  const url = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]));
  const src = (p: string | null) => (p ? url.get(p) ?? undefined : undefined);

  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader title="IDs" subtitle="Driver licenses, passports and other ID cards" />

      <details className="life-card">
        <summary className="cursor-pointer font-semibold text-navy">Add an ID</summary>
        <form action={saveIdCard} className="mt-4 space-y-4">
          <Fields />
          <SaveButton className={`${primaryButtonClass} py-2 text-sm`}>Add</SaveButton>
        </form>
      </details>

      {cards.length === 0 && <EmptyState>No IDs yet.</EmptyState>}

      {cards.map((c) => (
        <Card key={c.id} title={`${c.person} · ${TYPE_LABEL[c.type]}`}>
          <p className="text-sm text-body-text">
            <span className="text-muted">ID number</span> <span className="font-semibold text-navy">{c.id_number}</span>
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Photo src={src(c.image_front_path)} alt="Front" />
            <Photo src={src(c.image_back_path)} alt="Back" />
          </div>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-semibold text-blue">Edit</summary>
            <form action={saveIdCard} className="mt-3 space-y-4">
              <Fields c={c} />
              <div className="flex gap-2">
                <SaveButton className={`${primaryButtonClass} py-2 text-sm`} />
                <button formAction={deleteIdCard} className={`${buttonClass} py-2 text-sm`}>Delete</button>
              </div>
            </form>
          </details>
        </Card>
      ))}
    </div>
  );
}
