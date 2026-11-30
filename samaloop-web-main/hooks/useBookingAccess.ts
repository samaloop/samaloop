"use client";
import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
export default function useBookingAccess(onAllowed: () => void, locale: string) {
  const router = useRouter();
  const callback = useRef(onAllowed);
  callback.current = onAllowed;
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const requestBooking = useCallback(async () => {
    setChecking(true); setError("");
    const prefix = locale === "en" ? "/en" : "";
    const returnUrl = new URL(window.location.href);
    returnUrl.searchParams.set("book", "1");
    const next = returnUrl.pathname + returnUrl.search;
    try {
      const response = await fetch("/api/account/profile", { cache: "no-store" });
      if (response.status === 401) { router.push(`${prefix}/login?next=${encodeURIComponent(next)}`); return; }
      if (response.status === 403) {
        setError(locale === "en" ? "Coach accounts cannot book sessions." : "Akun coach tidak bisa melakukan booking.");
        return;
      }
      if (!response.ok) throw new Error("PROFILE_UNAVAILABLE");
      const data = await response.json();
      if (data.missing?.length) { router.push(`${prefix}/account?next=${encodeURIComponent(next)}`); return; }
      callback.current();
    } catch { setError(locale === "en" ? "Unable to check your profile. Please try again." : "Profil belum dapat diperiksa. Silakan coba lagi."); }
    finally { setChecking(false); }
  }, [locale, router]);
  return { requestBooking, checking, error };
}
