import { AR, type T } from "@/i18n/ui";
import { emailProblem } from "@/lib/email-typo";
import type { FormReader } from "@/lib/admin/form";
import { cairoDayEnd, fromCairoLocal, toCairoLocal } from "./cairo-time";
import { isDialable, normalizePhone } from "./fields";

// A developer's clients in AqarArena Sales (spec sections 3, 4, 5.6 and 9) as pure rules, so they are
// unit-tested: stages, the phone that makes a client unique within a developer, the forms, who may see
// or change a client, and when a follow-up is due. A client belongs to one developer and one
// salesperson: agents see their own, team leads the whole team's; nothing crosses developers. The
// queries that apply these rules are in scope.ts (salesClientWhere).

export const CLIENT_STAGES = ["NEW", "CONTACTED", "NEGOTIATING", "WON", "LOST"] as const;
export type ClientStageValue = (typeof CLIENT_STAGES)[number];
/** A client's stage in the reader's language (Arabic where `t` is left out). */
export const stageLabel = (stage: ClientStageValue, t: T = AR): string =>
  ({
    NEW: t("New", "جديد"),
    CONTACTED: t("Contacted", "اتكلمنا"),
    NEGOTIATING: t("Negotiating", "بنتفاوض"),
    WON: t("Bought", "اشترى"),
    LOST: t("Dropped", "مكمّلش"),
  })[stage];

/** The signed-in salesperson. */
/** `t`: the language messages about this salesperson's actions are written in (Arabic where left out). */
export type ClientActor = { id: string; role: "AGENT" | "LEAD"; developerId: string; t?: T };
/** What the permission rules need to know about a client. */
export type ClientFacts = { ownerId: string; developerId: string };

const sameCompany = (actor: ClientActor, client: ClientFacts) => actor.developerId === client.developerId;
/** Its owner, or a team lead of the same developer. */
export const canSeeClient = (actor: ClientActor, client: ClientFacts) => sameCompany(actor, client) && (client.ownerId === actor.id || actor.role === "LEAD");
export const canEditClient = canSeeClient;
/** Only a team lead of the same developer hands a client to another salesperson. */
export const canTransferClient = (actor: ClientActor, client: ClientFacts) => sameCompany(actor, client) && actor.role === "LEAD";
/** Only a team lead deletes a client (a privacy request); agents mark it «مكمّلش». */
export const canDeleteClient = canTransferClient;
/** Only a team lead exports the team's clients (spec section 9). */
export const canExportClients = (actor: ClientActor) => actor.role === "LEAD";

/** What an erased client's offers and holds say instead of the client's name (decision 1, revised). */
export const DELETED_CLIENT_NAME = "عميل محذوف"; // i18n-skip: stored in place of an erased name, as the client's own pages show it

/** A phone typed for a new client that is already someone's in the team. Within one developer only. */
export const registeredWith = (owner: string, mine: boolean, t: T = AR) =>
  mine ? t("This client is already registered to you, pick them from your clients", "العميل ده مسجّل عندك بالفعل، اختاره من عملائك") : t(`This client is registered to ${owner}`, `العميل ده مسجّل عند ${owner}`);

/**
 * A phone typed for an offer's, a hold's or a comparison's new client that is already a client of the
 * team: reused when `actor` may use that client, exactly as picking it by id would allow (canSeeClient:
 * an agent their own, a team lead any of the team's); otherwise refused with whose client it is.
 */
export function typedPhoneMatch(actor: ClientActor, taken: ClientFacts & { ownerName: string }): { reuse: true } | { reuse: false; message: string } {
  return canSeeClient(actor, taken) ? { reuse: true } : { reuse: false, message: registeredWith(taken.ownerName, false) };
}

/**
 * The phone as one key, so one person is one client within a developer: digits only, with Egypt's code.
 * 01…, 1… (mobile without its 0), +20 1…, 0020 1… and +20 01… all give 201…; a local landline 02…
 * gives 202…; another country's number keeps its own code (typed with its + code). Null when it is too
 * short or too long: an Egyptian mobile (201…) must have exactly 12 digits, anything else 8 to 15.
 */
export function phoneKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = normalizePhone(raw).replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("200")) d = `20${d.slice(3)}`;
  else if (d.startsWith("0")) d = `20${d.slice(1)}`;
  else if (/^1[0125]\d{8}$/.test(d)) d = `20${d}`;
  if (d.startsWith("201")) return d.length === 12 ? d : null;
  return d.length >= 8 && d.length <= 15 ? d : null;
}

/** An email as compared: trimmed, any case. Null when there is none. */
export const emailKey = (email: string | null | undefined): string | null => email?.trim().toLowerCase() || null;

/** What else of the developer's the match reads: its other clients' phone keys, and its salespeople's emails (emailKey). */
export type KnownContacts = { otherPhoneKeys: ReadonlySet<string>; staffEmails: ReadonlySet<string> };
const NOTHING_KNOWN: KnownContacts = { otherPhoneKeys: new Set(), staffEmails: new Set() };

/**
 * Whether an offer made before clients existed (no clientId) was for this client. Its phone is the same
 * number (phoneKey); or its email is the same address, ignoring case and spaces around it, and nothing says
 * it is someone else: not two different phone numbers (a couple sharing one address), not a number that is
 * another client's of the developer, and not an address of one of the developer's own salespeople (typed to
 * try an offer out). The erasure (client-erasure.ts) reaches those offers this way.
 */
export function sameClientContact(
  client: { phoneKey: string | null; email: string | null },
  offer: { clientPhone: string | null; clientEmail: string | null },
  known: KnownContacts = NOTHING_KNOWN,
): boolean {
  const phone = phoneKey(offer.clientPhone);
  if (phone && known.otherPhoneKeys.has(phone)) return false;
  if (phone && client.phoneKey) return phone === client.phoneKey;
  const email = emailKey(client.email);
  return email !== null && email === emailKey(offer.clientEmail) && !known.staffEmails.has(email);
}

/** A client as typed in a form, before it is saved. */
export type NewClient = { name: string; phone: string | null; phoneKey: string | null; email: string | null };
/** Who an offer is for: one of the salesperson's clients, or a new one typed in the same form. */
export type ClientChoice = { id: string } | { new: NewClient };

export type ClientFieldNames = { name: string; phone: string; email: string };
export const CLIENT_FIELDS: ClientFieldNames = { name: "name", phone: "phone", email: "email" };
/** The new-offer form's own names for the same fields. */
export const OFFER_CLIENT_FIELDS: ClientFieldNames = { name: "clientName", phone: "clientPhone", email: "clientEmail" };
/** One address, nothing that would make it a list of them. */
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

/** A client's name, phone and email. */
export function readClientFields(f: FormReader, n: ClientFieldNames = CLIENT_FIELDS): NewClient {
  const name = f.requiredText(n.name, 100);
  const raw = f.text(n.phone, { max: 40 });
  const phone = raw ? normalizePhone(raw) : null;
  const key = phone ? phoneKey(phone) : null;
  if (phone && (!isDialable(phone) || !key)) f.errors[n.phone] ??= f.t("Enter a full mobile number", "اكتب رقم موبايل كامل");
  const email = f.text(n.email, { max: 200 });
  const wrong = email && emailProblem(email, EMAIL, f.t);
  if (wrong) f.errors[n.email] ??= wrong;
  return { name, phone, phoneKey: key, email };
}

/** The new-client and edit forms: the details and a standing note. */
export function readClientForm(f: FormReader) {
  return { ...readClientFields(f), notes: f.text("notes", { max: 2000 }) };
}

const DAY = 86_400_000;
/** A follow-up can be set up to a year ahead. */
export const MAX_FOLLOW_UP_DAYS = 366;

/** The stage and the next follow-up. The time is typed on Cairo's clock; empty clears it. */
export function readClientStatus(f: FormReader, now = new Date()) {
  const stage = f.oneOf("stage", CLIENT_STAGES, { required: true }) ?? "NEW";
  const typed = f.raw("nextFollowUpAt");
  let nextFollowUpAt: Date | null = null;
  if (typed) {
    nextFollowUpAt = fromCairoLocal(typed);
    if (!nextFollowUpAt) f.errors.nextFollowUpAt = f.t("Choose a valid day and time", "اختار يوم وساعة صحيحين");
    else if (nextFollowUpAt.getTime() > now.getTime() + MAX_FOLLOW_UP_DAYS * DAY) f.errors.nextFollowUpAt = f.t("The follow-up can be at most a year from today", "المتابعة لحد سنة من النهارده بالكتير");
  }
  return { stage, nextFollowUpAt };
}

/** What a client's edit forms are about, as their fields show it: text, or null when empty. */
export type StatusText = { stage: string; nextFollowUpAt: string | null };
export type DetailsText = { name: string; phone: string | null; email: string | null; notes: string | null };
export const statusText = (c: { stage: string; nextFollowUpAt: Date | null }): StatusText => ({ stage: c.stage, nextFollowUpAt: c.nextFollowUpAt ? toCairoLocal(c.nextFollowUpAt) : null });
export const detailsText = (c: DetailsText): DetailsText => ({ name: c.name, phone: c.phone, email: c.email, notes: c.notes });

/** Each form posts, next to a field, the value it was opened with: <field>Was. */
export const wasName = (field: string) => `${field}Was`;
const readWas = (f: FormReader, field: string) => f.raw(wasName(field)) || null;
export const readStatusWas = (f: FormReader): StatusText => ({ stage: f.raw(wasName("stage")), nextFollowUpAt: readWas(f, "nextFollowUpAt") });
export const readDetailsWas = (f: FormReader): DetailsText => ({ name: f.raw(wasName("name")), phone: readWas(f, "phone"), email: readWas(f, "email"), notes: readWas(f, "notes") });

/** The same text in a field: browsers post a text area's line breaks as \r\n, and fields are trimmed. */
export const sameText = (a: string | null, b: string | null) => {
  const plain = (v: string | null) => (v ?? "").replace(/\r\n?/g, "\n").trim();
  return plain(a) === plain(b);
};

/**
 * Saving a form opened a while ago (phase-4 review): `was` is what it was opened with, `typed` what was
 * sent, `row` what is saved now. Only the fields the user changed are written (`data`), so a field someone
 * else changed meanwhile keeps their value; a field both changed, to different values, is a `clash`.
 */
export function mergeEdit<T extends Record<string, string | null>>(was: T, typed: T, row: T): { data: Partial<T>; clash: (keyof T & string)[] } {
  const data: Partial<T> = {};
  const clash: (keyof T & string)[] = [];
  for (const key of Object.keys(typed) as (keyof T & string)[]) {
    if (sameText(typed[key], was[key]) || sameText(typed[key], row[key])) continue;
    if (sameText(row[key], was[key])) data[key] = typed[key];
    else clash.push(key);
  }
  return { data, clash };
}

/** The stages a client is done with. */
const CLOSED_STAGES: readonly string[] = ["WON", "LOST"];

/**
 * mergeEdit for the stage and the follow-up. A save that moves the client to «اشترى» or «مكمّلش» without
 * setting a new follow-up clears the one it was opened with (decision 13); one set by someone else
 * meanwhile, or set later, stays.
 */
export function mergeStatus(was: StatusText, typed: StatusText, row: StatusText) {
  const { data, clash } = mergeEdit(was, typed, row);
  const untouched = sameText(typed.nextFollowUpAt, was.nextFollowUpAt) && sameText(row.nextFollowUpAt, was.nextFollowUpAt);
  if (data.stage && CLOSED_STAGES.includes(data.stage) && untouched && row.nextFollowUpAt) data.nextFollowUpAt = null;
  return { data, clash };
}

export const clientChanged = (t: T = AR) => t("The data changed while you had the page open, review it and save again", "البيانات اتغيّرت وإنت فاتح الصفحة، راجعها واحفظ تاني");
/** Under a field both changed. */
export const fieldChanged = (t: T = AR) => t("Changed while you had the page open", "اتغيّرت وإنت فاتح الصفحة");

/** A dated note on the client's file. */
export function readNote(f: FormReader): string | null {
  return f.text("text", { required: true, max: 2000 });
}

export type FollowUpState = "OVERDUE" | "TODAY" | "LATER";
export const followUpLabel = (state: Exclude<FollowUpState, "LATER">, t: T = AR): string => (state === "OVERDUE" ? t("Overdue", "متأخرة") : t("Today", "النهارده"));

/** Overdue (its time has passed), today (before Cairo's midnight) or later; null without a follow-up. */
export function followUpState(at: Date | null, now = new Date()): FollowUpState | null {
  if (!at) return null;
  if (at.getTime() < now.getTime()) return "OVERDUE";
  return at.getTime() < cairoDayEnd(now).getTime() ? "TODAY" : "LATER";
}
