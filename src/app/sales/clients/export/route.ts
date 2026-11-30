import { cairoDate } from "@/lib/catalog/schedule";
import { exportClients } from "@/lib/sales/client-service";
import { canExportClients } from "@/lib/sales/clients";
import { clientsCsv } from "@/lib/sales/csv";
import { currentSalesAccount } from "@/lib/sales/session";
import { withinRate } from "@/lib/throttle";

// A team lead's CSV of the team's clients (spec section 9; decision 8). Under /sales so the session
// cookie comes with it. Never cached; logged with the company and the count only, never a client's
// details; at most EXPORTS_PER_HOUR an hour per lead. Agents get 404.

const EXPORTS_PER_HOUR = 10;
const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET() {
  const me = await currentSalesAccount();
  if (!me || me.mustChangePassword) return new Response("Sign in", { status: 401, headers: NO_STORE });
  const actor = { id: me.id, role: me.role, developerId: me.developer.id };
  if (!canExportClients(actor)) return new Response("Not found", { status: 404, headers: NO_STORE });
  if (!(await withinRate(`clients-export:${me.id}`, EXPORTS_PER_HOUR, 60))) {
    return new Response("صدّرت كتير في الساعة دي. جرّب تاني بعد شوية.", {
      status: 429,
      headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8", "Retry-After": "3600" },
    });
  }
  const rows = await exportClients(actor);
  console.info("[clients-export]", { developer: me.developer.id, count: rows.length });
  return new Response(clientsCsv(rows), {
    headers: {
      ...NO_STORE,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="aqararena-clients-${cairoDate(new Date())}.csv"`,
    },
  });
}
