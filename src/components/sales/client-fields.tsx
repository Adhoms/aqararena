import { toCairoLocal } from "@/lib/sales/cairo-time";
import { CLIENT_STAGES, STAGE_LABELS, type ClientStageValue } from "@/lib/sales/clients";
import { Field, SALES_INPUT, describedBy } from "./field";

type Details = { name: string; phone: string | null; email: string | null; notes: string | null };

/** Name, phone, email and the standing note, for a new client or its edit form. `prefix` keeps ids unique on the page. */
export function ClientDetailsFields({ prefix, client }: { prefix: string; client?: Details }) {
  const id = (n: string) => `${prefix}-${n}`;
  return (
    <>
      <Field name="name" id={id("name")} label="الاسم *">
        <input id={id("name")} name="name" maxLength={100} autoComplete="off" defaultValue={client?.name ?? ""} aria-describedby={describedBy(id("name"), false)} className={SALES_INPUT} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="phone" id={id("phone")} label="الموبايل" hint="عميل واحد لكل رقم في الشركة؛ لو الرقم مسجّل لزميل هتعرف عند مين. الرقم اللي برّه مصر اكتبه بكود البلد بعد +.">
          <input id={id("phone")} name="phone" type="tel" dir="ltr" maxLength={40} autoComplete="off" defaultValue={client?.phone ?? ""} aria-describedby={describedBy(id("phone"))} className={SALES_INPUT} />
        </Field>
        <Field name="email" id={id("email")} label="الإيميل">
          <input id={id("email")} name="email" type="email" dir="ltr" maxLength={200} autoComplete="off" defaultValue={client?.email ?? ""} aria-describedby={describedBy(id("email"), false)} className={SALES_INPUT} />
        </Field>
      </div>
      <Field name="notes" id={id("notes")} label="ملاحظات" hint="بيدوّر على إيه، ميزانيته، أي حاجة تفيدك. لحد ٢٠٠٠ حرف.">
        <textarea id={id("notes")} name="notes" rows={3} maxLength={2000} defaultValue={client?.notes ?? ""} aria-describedby={describedBy(id("notes"))} className="admin-input text-base sm:text-sm" />
      </Field>
    </>
  );
}

/** The stage and the next follow-up (a Cairo time; empty for none). `editing`: on the client's file, in its side column on a wide screen (one above the other there). */
export function ClientStatusFields({ prefix, stage = "NEW", nextFollowUpAt = null, editing = false }: { prefix: string; stage?: ClientStageValue; nextFollowUpAt?: Date | null; editing?: boolean }) {
  const id = (n: string) => `${prefix}-${n}`;
  return (
    <div className={`grid gap-4 sm:grid-cols-2 ${editing ? "lg:grid-cols-1" : ""}`}>
      <Field name="stage" id={id("stage")} label="المرحلة" hint={editing ? "لما تختار «اشترى» أو «مكمّلش» من غير متابعة جديدة، المتابعة القديمة بتتمسح." : undefined}>
        <select id={id("stage")} name="stage" defaultValue={stage} aria-describedby={describedBy(id("stage"), editing)} className={SALES_INPUT}>
          {CLIENT_STAGES.map((s) => (
            <option key={s} value={s}>
              {STAGE_LABELS[s]}
            </option>
          ))}
        </select>
      </Field>
      <Field name="nextFollowUpAt" id={id("follow")} label="المتابعة الجاية" hint="بتوقيت القاهرة. سيبها فاضية لو مفيش متابعة.">
        <input
          id={id("follow")}
          name="nextFollowUpAt"
          type="datetime-local"
          dir="ltr"
          defaultValue={nextFollowUpAt ? toCairoLocal(nextFollowUpAt) : ""}
          aria-describedby={describedBy(id("follow"))}
          className={`${SALES_INPUT} tabular-nums`}
        />
      </Field>
    </div>
  );
}
