import Link from "next/link";
import { SalesCard } from "@/components/sales/sales-shell";
import { getT } from "@/i18n/server";

// Something that doesn't exist and something of another company's, or a colleague's, look the same on purpose.
export default async function SalesNotFound() {
  const t = await getT();
  return (
    <SalesCard title={t("This page doesn't exist", "الصفحة دي مش موجودة")} subtitle={t("Maybe the unit, client, offer or comparison you're looking for was removed or moved, or this link isn't yours.", "يمكن الوحدة أو العميل أو العرض أو المقارنة اللي بتدوّر عليها اتشالت أو اتنقلت، أو الرابط ده مش ليك.")}>
      <Link href="/sales" className="admin-btn min-h-11 justify-center self-start sm:min-h-0">
        {t("Back to inventory", "رجوع للمخزون")}
      </Link>
    </SalesCard>
  );
}
