import { del } from "@vercel/blob";

// Deleting offers' stored PDFs (Vercel Blob), always after the commit that left them without a row.

/** How many files one call deletes. */
export const PDF_BATCH = 100;

/** A stored file's name ("offers/<uuid>.pdf"), for the log: random, so it says nothing about the offer. */
export function blobPathname(url: string): string {
  try {
    return new URL(url).pathname.replace(/^\/+/, "");
  } catch {
    return "(not a url)";
  }
}

/**
 * Deletes stored offer PDFs, in batches, each tried twice. A failure is logged with the files' names, so
 * they can be deleted by hand (no row points at them any more), and never thrown: the change that led
 * here is already saved.
 */
export async function deleteOfferPdfs(urls: (string | null)[], remove: (urls: string[]) => Promise<void> = del, on = Boolean(process.env.BLOB_READ_WRITE_TOKEN)): Promise<void> {
  if (!on) return;
  const all = [...new Set(urls.flatMap((url) => url ?? []))];
  for (let i = 0; i < all.length; i += PDF_BATCH) {
    const batch = all.slice(i, i + PDF_BATCH);
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await remove(batch);
        break;
      } catch (e) {
        if (attempt === 2) console.error("[offer-pdf-delete]", { files: batch.map(blobPathname) }, e);
      }
    }
  }
}
