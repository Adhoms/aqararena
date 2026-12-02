"use client";

import { useT } from "@/i18n/client";
import { currencySignUi, formatNumber } from "@/lib/format";
import type { Currency } from "@/lib/property";

/**
 * An amount on the Sales screens in the project's currency, Western digits kept left to right inside an
 * Arabic line: "4,850,000 ج.م" with the sign after the figure, "$250,000" with the dollar sign before it;
 * in English "EGP 4,850,000".
 */
export function Money({ value, currency }: { value: number; currency: Currency }) {
  const t = useT();
  const n = formatNumber(Math.round(value), t.locale);
  const sign = currencySignUi(currency, t.locale);
  if (currency === "USD" || t.locale === "en")
    return (
      <bdi dir="ltr" className="whitespace-nowrap">
        {sign}
        {currency === "USD" ? "" : "\u00a0"}
        {n}
      </bdi>
    );
  return (
    <>
      <bdi dir="ltr" className="whitespace-nowrap">
        {n}
      </bdi>{" "}
      {sign}
    </>
  );
}
