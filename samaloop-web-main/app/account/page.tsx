import type { Metadata } from "next";
import AccountPage from "@/components/auth/AccountPage";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Samaloop | Akun Saya", robots: { index: false, follow: false } };
export default function Page() { return <AccountPage />; }
