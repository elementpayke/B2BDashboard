import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DesignPageView, designPageMetadata } from "@/features/marketing/DesignPageView";
import { findDesignPage } from "@/features/marketing/designPages";
import { liveRatesJsonLd, loadLiveRates, withLiveRates } from "@/features/marketing/liveRates";

/** The design's exchange-rates page with live, server-rendered rates (re-read hourly). */
export const revalidate = 3600;

export function generateMetadata(): Metadata {
  const page = findDesignPage("exchange-rates");
  return page ? designPageMetadata(page) : {};
}

export default async function ExchangeRatesPage() {
  const page = findDesignPage("exchange-rates");
  if (!page) notFound();
  const live = await loadLiveRates();
  return <DesignPageView page={withLiveRates(page, live)} extraJsonLd={liveRatesJsonLd(live)} />;
}
