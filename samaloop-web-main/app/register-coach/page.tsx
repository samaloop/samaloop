import { Suspense } from "react";
import type { Metadata } from "next";
import AuthForm from "@/components/auth/AuthForm";

export const metadata: Metadata = {
  title: "Samaloop | Coach Account",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Page() {
  return <Suspense fallback={<div className="container p-5" role="status">Loading…</div>}>
    <AuthForm mode="register-coach" />
  </Suspense>;
}
