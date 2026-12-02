import "server-only";
import { db } from "@/lib/db";
import type { Fields, ProfileDraft, ProjectDraft } from "./draft-types";
import { draftFromDeveloper, draftFromProject, projectInclude } from "./drafts";
import { isTypePlan } from "@/lib/type-plans";
import { matchTypologies } from "./match-typologies";
import type { T } from "@/i18n/ui";
import { allProfileFields, allProjectFields, distanceFields, planFields, portalMediaKinds, portalPhotoGroups, typologyFields, type FieldDef } from "./fields";

// What the admin sees before approving: the live version next to the proposed one, field by field.

export type DiffRow = { label: string; before: string; after: string; changed: boolean };
export type DiffSection = { title: string; rows: DiffRow[] };
export type MediaDiff = { added: string[]; removed: string[]; kept: string[] };

function show(t: T, def: FieldDef, v: string | string[] | undefined, areas: Map<string, string>): string {
  if (v === undefined) return "";
  if (Array.isArray(v)) return v.map((x) => def.choices?.find((c) => c.value === x)?.label ?? x).join(t(", ", "، "));
  const text = v.trim();
  if (!text) return "";
  if (def.type === "area") return areas.get(text) ?? text;
  if (def.choices) return def.choices.find((c) => c.value === text)?.label ?? text;
  if (def.type === "number") {
    const n = Number(text.replace(/[,\s]/g, ""));
    return Number.isFinite(n) ? n.toLocaleString(t.locale === "ar" ? "ar-EG" : "en-US") : text;
  }
  return text;
}

function fieldRows(t: T, defs: FieldDef[], before: Fields | null, after: Fields, areas: Map<string, string>): DiffRow[] {
  return defs.map((d) => {
    const b = before ? show(t, d, before[d.key], areas) : "";
    const a = show(t, d, after[d.key], areas);
    return { label: d.label, before: b, after: a, changed: b !== a };
  });
}

const summary = (t: T, defs: FieldDef[], f: Fields, areas: Map<string, string>) =>
  defs
    .map((d) => [d.label, show(t, d, f[d.key], areas)] as const)
    .filter(([, v]) => v)
    .map(([l, v]) => `${l}: ${v}`)
    .join(" · ");

/** Rows matched by a key (unit type code); others compared as whole lines. */
function listRows(t: T, defs: FieldDef[], before: Fields[], after: Fields[], key: ((f: Fields) => string) | null, areas: Map<string, string>, name: string): DiffRow[] {
  const line = (f: Fields) => summary(t, defs, f, areas);
  if (key) {
    const old = new Map(before.map((f) => [key(f), f]));
    const rows: DiffRow[] = after.map((f) => {
      const prev = old.get(key(f));
      old.delete(key(f));
      const label = `${name} ${String(f.code ?? "")}`;
      if (!prev) return { label, before: "", after: line(f), changed: true };
      // An existing row: list only the fields that changed, so the change is easy to see.
      const changes = defs
        .map((d) => [d.label, show(t, d, prev[d.key], areas), show(t, d, f[d.key], areas)] as const)
        .filter(([, b, a]) => b !== a);
      if (!changes.length) return { label, before: line(prev), after: line(f), changed: false };
      return {
        label,
        before: changes.map(([l, b]) => `${l}: ${b || "—"}`).join(" · "),
        after: changes.map(([l, , a]) => `${l}: ${a || "—"}`).join(" · "),
        changed: true,
      };
    });
    for (const [k, f] of old) rows.push({ label: `${name} ${k}`, before: line(f), after: t("(removed)", "(اتشال)"), changed: true });
    return rows;
  }
  const b = before.map(line);
  const a = after.map(line);
  return [
    ...a.map((l) => ({ label: name, before: b.includes(l) ? l : "", after: l, changed: !b.includes(l) })),
    ...b.filter((l) => !a.includes(l)).map((l) => ({ label: name, before: l, after: t("(removed)", "(اتشال)"), changed: true })),
  ];
}

export async function projectReview(projectId: string | null, draft: ProjectDraft, t: T) {
  const [areasList, live] = await Promise.all([
    db.area.findMany({ select: { id: true, nameAr: true, nameEn: true } }),
    projectId ? db.project.findUnique({ where: { id: projectId }, include: projectInclude }) : null,
  ]);
  const areas = new Map(areasList.map((a) => [a.id, a.nameAr]));
  const before = live ? draftFromProject(live) : null;
  // A renamed unit type keeps its live id, so it shows as a change rather than removed + added.
  const code = (f: Fields) => (typeof f.liveId === "string" && f.liveId) || String(f.code ?? "").trim().toLowerCase();

  // A draft saved before the currency setting has no currency: approving it keeps the live one, so it isn't a change.
  const currencyGiven = typeof draft.project.currency === "string" && draft.project.currency !== "";
  const projectFieldDefs = allProjectFields(t).filter((d) => d.type !== "image" && (currencyGiven || d.key !== "currency"));

  const sections: DiffSection[] = [
    { title: t("Project details", "بيانات المشروع"), rows: fieldRows(t, projectFieldDefs, before?.project ?? null, draft.project, areas) },
    { title: t("Unit models", "نماذج الوحدات"), rows: listRows(t, typologyFields(t), before?.typologies ?? [], draft.typologies, code, areas, t("Model", "نموذج")) },
    { title: t("Payment plans", "أنظمة السداد"), rows: listRows(t, planFields(t), before?.plans ?? [], draft.plans, null, areas, t("Plan", "نظام")) },
    { title: t("Distances", "المسافات"), rows: listRows(t, distanceFields(t), before?.distances ?? [], draft.distances, null, areas, t("Distance", "مسافة")) },
  ];

  const beforeUrls = new Set([...(before?.media.map((m) => m.url) ?? []), ...(before?.project.masterPlanUrl ? [String(before.project.masterPlanUrl)] : [])]);
  const afterUrls = [...draft.media.map((m) => m.url), ...(draft.project.masterPlanUrl ? [String(draft.project.masterPlanUrl)] : [])];
  const media: MediaDiff = {
    added: afterUrls.filter((u) => !beforeUrls.has(u)),
    kept: afterUrls.filter((u) => beforeUrls.has(u)),
    removed: [...beforeUrls].filter((u) => !afterUrls.includes(u)),
  };
  const typeOf = (m: { kind: string; typologyCode?: string }) => (isTypePlan(m.kind) && m.typologyCode ? t(`Model ${m.typologyCode}`, `نموذج ${m.typologyCode}`) : "");
  const labels = new Map(
    [...(before?.media ?? []), ...draft.media].map((m) => [
      m.url,
      [portalMediaKinds(t).find((k) => k.value === m.kind)?.label, portalPhotoGroups(t).find((g) => g.value === m.group)?.label, typeOf(m)].filter(Boolean).join(" · "),
    ]),
  );
  // Plans already on the site that move to another type. A draft saved before types were set on files changes none.
  const was = new Map((before?.media ?? []).map((m) => [m.url, m]));
  const liveCode = new Map((before?.typologies ?? []).map((ty) => [String(ty.code ?? "").trim().toLowerCase(), ty.liveId]));
  const draftCode = new Map(draft.typologies.map((ty) => [String(ty.code ?? "").trim().toLowerCase(), ty.liveId || undefined]));
  /** The type behind a code, so a type that was only renamed isn't a move. */
  const same = (a: string, b: string) => a === b || (liveCode.get(a) !== undefined && liveCode.get(a) === draftCode.get(b));
  const moved = draft.media.flatMap((m) => {
    const b = was.get(m.url);
    if (!b || m.typologyCode === undefined) return [];
    const [from, to] = [isTypePlan(b.kind) ? (b.typologyCode ?? "") : "", isTypePlan(m.kind) ? m.typologyCode : ""];
    if (same(from.trim().toLowerCase(), to.trim().toLowerCase())) return [];
    return [{ label: m.captionAr || decodeURIComponent(m.url.split("/").pop() ?? "").slice(0, 60) || t("Floor plan", "مسقط"), before: from ? t(`Model ${from}`, `نموذج ${from}`) : t("Whole project", "المشروع كله"), after: to ? t(`Model ${to}`, `نموذج ${to}`) : t("Whole project", "المشروع كله"), changed: true }];
  });
  if (moved.length) sections.push({ title: t("Floor plans whose model changed", "مساقط اتغيّر نموذجها"), rows: moved });
  if (draft.project.masterPlanUrl) labels.set(String(draft.project.masterPlanUrl), t("Master plan", "الماستر بلان"));

  // Live unit types the draft drops, with how many units go with them.
  let unitsLost: { code: string; units: number }[] = [];
  if (live) {
    const matches = matchTypologies(
      live.typologies.map((ty) => ({ id: ty.id, code: ty.code })),
      draft.typologies.map((ty) => ({ code: String(ty.code ?? "").trim(), liveId: typeof ty.liveId === "string" && ty.liveId ? ty.liveId : null })),
    );
    const kept = new Set(matches.values());
    const dropped = live.typologies.filter((ty) => !kept.has(ty.id));
    if (dropped.length) {
      const counts = await db.unit.groupBy({ by: ["typologyId"], where: { typologyId: { in: dropped.map((ty) => ty.id) } }, _count: { _all: true } });
      unitsLost = dropped
        .map((ty) => ({ code: ty.code, units: counts.find((c) => c.typologyId === ty.id)?._count._all ?? 0 }))
        .filter((ty) => ty.units > 0);
    }
  }

  return { sections, media, mediaLabels: Object.fromEntries(labels), live: live ? { slug: live.slug, published: live.published } : null, unitsLost };
}

export async function profileReview(developerId: string, draft: ProfileDraft, t: T) {
  const dev = await db.developer.findUniqueOrThrow({ where: { id: developerId } });
  const before = draftFromDeveloper(dev);
  const rows = fieldRows(t, allProfileFields(t).filter((d) => d.type !== "image"), before.profile, draft.profile, new Map());
  const media: MediaDiff = { added: [], removed: [], kept: [] };
  const a = String(draft.profile.logoUrl ?? "");
  const b = String(before.profile.logoUrl ?? "");
  if (a && a === b) media.kept.push(a);
  else {
    if (a) media.added.push(a);
    if (b) media.removed.push(b);
  }
  return {
    sections: [{ title: t("Company details", "بيانات الشركة"), rows }],
    media,
    mediaLabels: { [a]: t("Logo", "الشعار"), [b]: t("Logo", "الشعار") } as Record<string, string>,
    live: null as { slug: string; published: boolean } | null,
  };
}
