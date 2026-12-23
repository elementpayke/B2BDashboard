import type { Metadata } from "next";
import PayPage from "@/features/payment-links/PayPage";

export const metadata: Metadata = {
  title: "Pay with Mboka",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : null);

export default async function Page({ params, searchParams }: PageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return <PayPage linkId={id} paymentId={one(query.payment)} bankUnavailable={one(query.bank) === "unavailable"} />;
}
