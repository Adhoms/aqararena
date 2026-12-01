import { SHAREABLE_STATES, type OfferState, type OfferStatusValue } from "./offers";

// Printing an offer's PDF as soon as it goes out, so it is ready before the share button's first tap
// (which waits only a few seconds for it). Nobody waits for this one: it runs after the response.

/** What printing ahead needs to know about the offer, as it reads now. */
export type PreprintOffer = { id: string; token: string | null; status: OfferStatusValue; state: OfferState; pdfUrl: string | null };

/**
 * Prints the offer `load` finds, only if it went out and may still be sent (an offer waiting for
 * approval is never printed). A failure is logged and never thrown: the share button and the email make
 * the PDF themselves when it isn't there.
 */
export async function preprintOfferPdf(
  id: string,
  load: () => Promise<PreprintOffer | null>,
  print: (offer: { id: string; token: string; pdfUrl: string | null }) => Promise<unknown>,
): Promise<void> {
  try {
    const offer = await load();
    if (offer?.status !== "ISSUED" || !offer.token || !SHAREABLE_STATES.includes(offer.state)) return;
    await print({ id: offer.id, token: offer.token, pdfUrl: offer.pdfUrl });
  } catch (e) {
    console.error("[offer-pdf-preprint]", { offer: id }, e);
  }
}
