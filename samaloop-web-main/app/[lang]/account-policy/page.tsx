import type { Metadata } from "next";
import AccountPolicy from "@/components/auth/AccountPolicy";
export const metadata: Metadata = { title: "Samaloop | Account Privacy Notice" };
export default function Page() { return <AccountPolicy />; }
