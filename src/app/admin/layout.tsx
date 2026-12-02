import type { Metadata } from "next";
import { UiDocument } from "@/components/ui-document";
import { getT } from "@/i18n/server";
import "../globals.css";
import "./admin.css";

// Every admin page checks the session per request, so navigations here wait for the server.
// That's fine for an internal tool; it opts the area out of instant-navigation validation.
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Admin", "لوحة التحكم")} | AqarArena`, robots: { index: false, follow: false } };
}

// The admin area is its own root layout, with no public header or footer. Its language (English unless
// Arabic was chosen) and theme (dark unless light was chosen) are the visitor's saved ones.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <UiDocument>{children}</UiDocument>;
}
