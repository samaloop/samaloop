import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CoachCompanyComponent from "@/components/page/CoachCompany";
import { isCompanyBlocked } from "@/lib/company/blocked";

type Props = Readonly<{
  params: { slug: string; coachSlug: string };
}>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return {
    title: "Samaloop | " + params.coachSlug,
    robots: {
      index: false,
      follow: false,
      nocache: true,
      googleBot: {
        index: false,
        follow: false,
      },
    },
  };
}

export default async function CoachCompanyPage({ params }: Props) {
  if (isCompanyBlocked(params.slug)) notFound();
  return (
    <CoachCompanyComponent slug={params.coachSlug} companySlug={params.slug} />
  );
}
