import type { Metadata } from "next";
import CoachAccountPage, { type CoachSearchParams } from "@/components/coach/CoachAccountPage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Samaloop | Coach Account", robots: { index: false, follow: false } };

export default function Page({ params, searchParams }: { params: { lang: string }; searchParams: CoachSearchParams }) {
  return <CoachAccountPage locale={params.lang} searchParams={searchParams} />;
}
