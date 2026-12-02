import { nameIn } from "@/i18n/ui";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/auth";
import { statsFor } from "@/lib/stats";
import { AdminShell } from "@/components/admin/admin-shell";
import { StatsTable } from "@/components/stats/stats-table";
import { getT } from "@/i18n/server";

// Visitor statistics for every published project, busiest first: what to show a developer
// when offering a subscription or a featured listing.
export default async function StatsPage() {
  const t = await getT();
  await requireAdmin();
  const projects = await db.project.findMany({
    where: { published: true },
    select: { id: true, nameAr: true, nameEn: true, developer: { select: { nameAr: true, nameEn: true } } },
  });
  const stats = await statsFor(projects.map((p) => p.id));
  const rows = projects
    .map((p) => ({ id: p.id, name: `${nameIn(t, p.nameAr, p.nameEn)} · ${nameIn(t, p.developer.nameAr, p.developer.nameEn)}`, href: `/admin/projects/${p.id}`, stats: stats.get(p.id)! }))
    .sort((a, b) => b.stats.totals.VIEW.now - a.stats.totals.VIEW.now || a.name.localeCompare(b.name, "ar"));

  return (
    <AdminShell title={t("Visitor statistics", "إحصائيات الزوار")} back={{ href: "/admin", label: t("Admin", "لوحة التحكم") }}>
      <section className="admin-panel">
        <StatsTable rows={rows} />
      </section>
    </AdminShell>
  );
}
