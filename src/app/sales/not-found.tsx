import Link from "next/link";
import { SalesCard } from "@/components/sales/sales-shell";

// Something that doesn't exist and something of another company's, or a colleague's, look the same on purpose.
export default function SalesNotFound() {
  return (
    <SalesCard title="الصفحة دي مش موجودة" subtitle="يمكن الوحدة أو العميل أو العرض أو المقارنة اللي بتدوّر عليها اتشالت أو اتنقلت، أو الرابط ده مش ليك.">
      <Link href="/sales" className="admin-btn min-h-11 justify-center self-start sm:min-h-0">
        رجوع للمخزون
      </Link>
    </SalesCard>
  );
}
