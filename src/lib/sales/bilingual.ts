import type { Locale } from "@/i18n/config";

// A line the system writes when an event happens (a client's file, a notice) is stored once, but read
// in whichever language the reader has chosen later: both wordings go in the same text, Arabic first,
// split by a separator no one types. A line stored before this holds Arabic only and is shown as it is.

const SEPARATOR = "\u241E";

/** Both wordings as one text of at most `max` characters (Arabic kept whole; the English one takes what is left). */
export function packText(ar: string, en: string, max: number): string {
  const arabic = ar.slice(0, max);
  const room = max - arabic.length - 1;
  return room > 0 ? `${arabic}${SEPARATOR}${en.slice(0, room)}` : arabic;
}

/** The wording for `locale`; text that holds one wording only is returned as stored. */
export function unpackText(text: string, locale: Locale): string {
  const at = text.indexOf(SEPARATOR);
  if (at === -1) return text;
  return locale === "ar" ? text.slice(0, at) : text.slice(at + 1) || text.slice(0, at);
}
