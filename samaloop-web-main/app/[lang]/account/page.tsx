import type { Metadata } from "next";
import AccountPage from "@/components/auth/AccountPage";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Samaloop | My Account", robots: { index: false, follow: false } };
export default function Page({ params }: { params: { lang: string } }) { return <AccountPage locale={params.lang} />; }
