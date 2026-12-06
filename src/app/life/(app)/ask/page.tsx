import type { Metadata } from 'next';
import { PageHeader } from '@/components/life/ui';
import AskChat from '@/components/life/ask/AskChat';

export const metadata: Metadata = { title: 'Ask', robots: { index: false, follow: false } };

// ?q= is a question typed into the sidebar's search (⌘K): asked on arrival.
export default async function AskPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return (
    <div className="max-w-2xl">
      <PageHeader title="Ask" subtitle="Plain-English questions, answered from your own records with the sources linked." />
      <AskChat key={q} initial={q?.trim() || undefined} />
    </div>
  );
}
