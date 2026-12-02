import type { Metadata } from "next";
import { UiDocument } from "@/components/ui-document";
import "../globals.css";
import "../admin/admin.css";

// Every /sales page checks the salesperson's session per request.
export const instant = false;

export const metadata: Metadata = {
  title: { default: "AqarArena Sales", template: "%s | AqarArena Sales" },
  robots: { index: false, follow: false },
};

// AqarArena Sales is its own root layout, with no public header or footer. Language and theme are the saved ones.
export default function SalesLayout({ children }: LayoutProps<"/sales">) {
  return <UiDocument bodyClassName="bg-ground text-ink">{children}</UiDocument>;
}
