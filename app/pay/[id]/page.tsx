import type { Metadata } from "next";
import PayPage from "@/features/payment-links/PayPage";
import { callMboka } from "@/lib/server/mbokaCall";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : null);

async function loadPreview(id: string): Promise<{ title: string; description: string } | null> {
  if (!/^pl_[A-Za-z0-9_-]{20,40}$/.test(id)) return null;
  try {
    const res = await callMboka(`/api/public/v1/payment-links/${id}`, { method: "GET", cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: { title?: string; business_name?: string; amount?: string; currency?: string } };
    const data = body.data;
    if (!data?.title) return null;
    const who = data.business_name || "a Mboka business";
    const amount = data.amount && data.amount !== "0.00" ? `${data.amount} ${data.currency || ""}`.trim() : "";
    return {
      title: amount ? `Pay ${amount} to ${who}` : `Pay ${who}`,
      description: data.title,
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const preview = await loadPreview(id);
  const title = preview?.title ?? "Pay with Mboka";
  const description = preview?.description ?? "Pay this Mboka payment link.";
  return {
    title,
    description,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export default async function Page({ params, searchParams }: PageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return <PayPage linkId={id} paymentId={one(query.payment)} bankUnavailable={one(query.bank) === "unavailable"} />;
}
