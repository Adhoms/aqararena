// A floor plan or a layout sketch may belong to one unit type (Media.typologyId, beside its project).
// The rules for it, pure so they are tested.

export const TYPE_PLAN_KINDS = ["FLOOR_PLAN_2D", "LAYOUT_SKETCH"] as const;
/** Whether a file of this kind may belong to a unit type. */
export const isTypePlan = (kind: string): boolean => (TYPE_PLAN_KINDS as readonly string[]).includes(kind);

/**
 * The plans a unit shows: its type's own; without any, the project's plans that belong to no type.
 * Never another type's. `project` may hold typed plans; they are left out.
 */
export function plansOfUnit<O, P extends { typologyId: string | null }>(own: O[], project: P[]): { ofType: true; plans: O[] } | { ofType: false; plans: P[] } {
  return own.length ? { ofType: true, plans: own } : { ofType: false, plans: project.filter((p) => p.typologyId === null) };
}

const key = (code: unknown) => String(code ?? "").trim().toLowerCase();

/**
 * In the portal editor plans point at a type by its code: when one type's code is being retyped, its plans
 * follow. Only a single, clear rename: not through an empty code, or one another type has at that moment
 * (those plans keep their code, and the check asks for a type).
 */
export function followRenamedCodes<M extends { typologyCode?: string }>(media: M[], before: { code?: unknown }[], after: { code?: unknown }[]): M[] {
  if (before.length !== after.length) return media;
  const changed = before.flatMap((b, i) => (key(b.code) !== key(after[i].code) ? [i] : []));
  if (changed.length !== 1) return media;
  const [from, to] = [key(before[changed[0]].code), key(after[changed[0]].code)];
  const times = (list: { code?: unknown }[], code: string) => list.filter((r) => key(r.code) === code).length;
  if (!from || !to || times(before, from) !== 1 || times(after, to) !== 1) return media;
  const code = String(after[changed[0]].code).trim();
  return media.map((item) => (key(item.typologyCode) === from ? { ...item, typologyCode: code } : item));
}
