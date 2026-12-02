import type { Metadata } from "next";
import { UiDocument } from "@/components/ui-document";
import { getT } from "@/i18n/server";
import "../globals.css";
import "../admin/admin.css";

// Every portal page checks the developer's session per request.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Developer portal", "بوابة المطورين")} | AqarArena`, robots: { index: false, follow: false } };
}

// The developer portal is its own root layout, with the admin's plain styles, language and theme.
export default function PortalLayout({ children }: LayoutProps<"/portal">) {
  return <UiDocument>{children}</UiDocument>;
}
