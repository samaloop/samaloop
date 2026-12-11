import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SearchCompany from "@/components/page/SearchCompany";
import { isCompanyBlocked } from "@/lib/company/blocked";

type Props = Readonly<{
  params: { slug: string };
}>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return {
    title: "Samaloop | " + params.slug,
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

export default async function SearchCompanyPage({ params }: Props) {
  if (isCompanyBlocked(params.slug)) notFound();
  return <SearchCompany slug={params.slug} />;
}
