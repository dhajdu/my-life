import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CONFIDENCE_THRESHOLD } from './legs';
import { matchEntryDoc, mergeEntryDoc, type EntryDoc, type ExtractedEntryDoc } from './entry-docs';

// Writes the visas and arrival cards read from one email, or queues them for
// review when Claude is unsure or the application they belong to is unclear.

const BUCKET = 'life-files';
export const ENTRY_DOC_SELECT =
  'id,kind,country,status,reference,document_number,entries,applied_on,issued_on,valid_from,valid_until,arrival_on,document_id,source_item_id';

const LABEL = { visa: 'visa', arrival_card: 'arrival card', visitor_pass: 'visitor pass' } as const;

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

// Keeps the PDF under a path derived from the email, so a retry reuses it.
async function storePdf(db: SupabaseClient, ownerId: string, sourceItemId: string, pdf: string, doc: ExtractedEntryDoc, receivedOn: string): Promise<string> {
  const path = `${ownerId}/entry-documents/${sourceItemId}.pdf`;
  const { data: existing, error } = await db.from('documents').select('id').eq('owner_id', ownerId).eq('storage_path', path).limit(1);
  check(error);
  if (existing?.length) return existing[0].id;
  check((await db.storage.from(BUCKET).upload(path, Buffer.from(pdf, 'base64'), { contentType: 'application/pdf', upsert: true })).error);
  const ins = await db
    .from('documents')
    .insert({
      owner_id: ownerId,
      storage_path: path,
      mime: 'application/pdf',
      title: `${doc.country} ${LABEL[doc.kind]}`,
      doc_date: doc.issued_on ?? receivedOn,
      source_item_id: sourceItemId,
    })
    .select('id')
    .single();
  check(ins.error);
  return ins.data!.id;
}

export async function applyEntryDocs(
  db: SupabaseClient,
  ownerId: string,
  sourceItemId: string,
  docs: ExtractedEntryDoc[],
  receivedAt: string,
  pdfs: string[]
): Promise<{ written: number; queued: number }> {
  const result = { written: 0, queued: 0 };
  if (!docs.length) return result;
  const receivedOn = new Date(receivedAt).toISOString().slice(0, 10);

  // Re-processing an item replaces its earlier pending proposals.
  check((await db.from('review_queue').delete().eq('source_item_id', sourceItemId).eq('status', 'pending')).error);
  const documentId = pdfs.length ? await storePdf(db, ownerId, sourceItemId, pdfs[0], docs[0], receivedOn) : null;

  for (const doc of docs) {
    const { data, error } = await db.from('entry_documents').select(ENTRY_DOC_SELECT).eq('owner_id', ownerId).eq('country', doc.country);
    check(error);
    const { target, ambiguous } = matchEntryDoc(doc, receivedOn, (data ?? []) as EntryDoc[]);
    const values = { owner_id: ownerId, ...mergeEntryDoc(doc, receivedOn, target, { source_item_id: sourceItemId, document_id: documentId }) };

    const reasons: string[] = [];
    if (doc.confidence < CONFIDENCE_THRESHOLD) reasons.push(`confidence ${doc.confidence.toFixed(2)}`);
    if (ambiguous) reasons.push(`more than one open ${doc.country} visa application`);
    if (reasons.length) {
      const { data: area } = await db.from('areas').select('id').eq('slug', 'places').maybeSingle();
      const proposed = target
        ? { action: 'update', table: 'entry_documents', id: target.id, values }
        : { action: 'upsert', table: 'entry_documents', values };
      check(
        (
          await db.from('review_queue').insert({
            owner_id: ownerId,
            source_item_id: sourceItemId,
            area_id: area?.id ?? null,
            kind: 'entry_document',
            proposed,
            confidence: doc.confidence,
            reason: `${doc.country} ${LABEL[doc.kind]}: ${reasons.join('; ')}`,
          })
        ).error
      );
      result.queued++;
      continue;
    }

    check((target ? await db.from('entry_documents').update(values).eq('id', target.id) : await db.from('entry_documents').insert(values)).error);
    result.written++;
  }
  return result;
}
