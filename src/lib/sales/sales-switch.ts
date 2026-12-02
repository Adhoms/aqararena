import { AR, type T } from "@/i18n/ui";
import "server-only";
import { db } from "@/lib/db";
import { freeYearEnd } from "./free-year";
import { isBusy, isDeadlock } from "./hold-errors";
import { limitLockWait, releaseHoldsOfCompany, TX_OPTIONS } from "./hold-service";

// AqarArena Sales is a paid service: the admin turns it on and off per company (Developer.salesEnabled).
// Off, nobody of the company's team can sign in or go on working, and its live holds end, so no unit
// stays held by a team that can't confirm it. Nothing is deleted: clients, offers and comparisons are
// there when it is turned on again, and the links clients already have (/o, /c) keep opening.

export type SalesSwitchResult = { ok: boolean; message: string; released: number };
const gone = (t: T): SalesSwitchResult => ({ ok: false, message: t("This company doesn't exist", "الشركة دي مش موجودة"), released: 0 });
const busy = (t: T): SalesSwitchResult => ({ ok: false, message: t("The company's holds are being changed right now. Try again shortly", "فيه تعديل شغال على حجوزات الشركة دي. جرّب تاني بعد شوية"), released: 0 });

/** Turns Sales on or off for a company. Off also signs its team out everywhere and releases its live holds. */
export async function setSalesEnabled(developerId: string, enabled: boolean, now = new Date(), t: T = AR): Promise<SalesSwitchResult> {
  for (let attempt = 1; ; attempt++) {
    try {
      const released = await db.$transaction(async (tx) => {
        await limitLockWait(tx);
        const { count } = await tx.developer.updateMany({ where: { id: developerId }, data: { salesEnabled: enabled } });
        if (!count) return null;
        if (enabled) {
          // The first time only: turning it off and on again doesn't start another free year.
          await tx.developer.updateMany({ where: { id: developerId, salesFreeUntil: null }, data: { salesFreeUntil: freeYearEnd(now) } });
          return 0;
        }
        // The accounts next, in id order: a hold or an offer being made right now has its account
        // share-locked, so this waits for it and the release below sees it; one that starts later waits
        // here, then reads the switch off (salesIsOn). NO KEY UPDATE is enough for that (it conflicts with
        // their FOR SHARE), and leaves alone an import that is writing a line or a notice for an account.
        await tx.$queryRaw`SELECT "id" FROM "SalesAccount" WHERE "developerId" = ${developerId} ORDER BY "id" FOR NO KEY UPDATE`;
        await tx.salesAccount.updateMany({ where: { developerId }, data: { sessionVersion: { increment: 1 } } });
        return releaseHoldsOfCompany(tx, developerId, now);
      }, TX_OPTIONS);
      if (released === null) return gone(t);
      return { ok: true, message: enabled ? t("AqarArena Sales turned on for the company ✓", "AqarArena Sales اتفعّل للشركة ✓") : t("AqarArena Sales turned off for the company ✓", "AqarArena Sales اتوقف للشركة ✓"), released };
    } catch (e) {
      if (attempt === 1 && isDeadlock(e)) continue;
      if (isBusy(e)) return busy(t);
      throw e;
    }
  }
}
