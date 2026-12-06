// Signed URLs for private storage (memories, documents). The buckets need the
// secret key, so the site API signs them after RLS proves the rows are mine
// (src/app/api/life/signed-urls). Never public URLs.
import * as WebBrowser from "expo-web-browser";
import { api } from "./api";
import { C } from "@/ui";

export type SignedKind = "memory-thumb" | "memory" | "document";

export async function signedUrls(kind: SignedKind, ids: string[]): Promise<Record<string, string>> {
  if (!ids.length) return {};
  const { urls } = await api<{ urls: Record<string, string> }>("/api/life/signed-urls", { kind, ids });
  return urls ?? {};
}

export async function signedUrl(kind: SignedKind, id: string): Promise<string | null> {
  return (await signedUrls(kind, [id]))[id] ?? null;
}

// Opens a private document (a lab report, a record's attachment) in the in-app browser.
export async function openDocument(id: string): Promise<void> {
  const url = await signedUrl("document", id);
  if (!url) throw new Error("Could not open the document.");
  await WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET, controlsColor: C.blue });
}
