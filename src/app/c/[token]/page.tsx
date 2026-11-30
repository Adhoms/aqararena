import { ComparisonDocument } from "@/components/comparison/comparison-document";
import { publicComparison } from "@/components/comparison/load";
import ComparisonNotFound from "./not-found";

// The client's comparison (spec 5.5). The token is the only key: 24 random bytes. An unknown token gets
// the not-found page rendered here rather than through notFound(), for the reason /o/[token]/page.tsx
// gives (the response has started; notFound() could only answer 200). A path that can't hold a token
// gets a real 404 from the proxy.
export const instant = false;

export default async function ComparisonPage({ params }: PageProps<"/c/[token]">) {
  const comparison = await publicComparison((await params).token);
  if (!comparison) return <ComparisonNotFound />;
  return <ComparisonDocument comparison={comparison} />;
}
