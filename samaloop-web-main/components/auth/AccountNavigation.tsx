"use client";
import Link from "next/link";
import useSWR from "swr";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { TbDoorExit, TbUserCircle } from "react-icons/tb";
import { useLocale } from "@/context/LocaleContext";
import { COACH_SESSION_KEY, type WebSession } from "@/lib/coach/model";
import styles from "./Profile.module.css";

export default function AccountNavigation({ onNavigate }: { onNavigate?: () => void }) {
  const { locale } = useLocale();
  const prefix = locale === "en" ? "/en" : "";
  const profileLabel = locale === "en" ? "My Profile" : "Profil Saya";
  const logoutLabel = locale === "en" ? "Sign Out" : "Keluar";
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { data, mutate } = useSWR<WebSession>(COACH_SESSION_KEY, async url => {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error("Session unavailable");
    return response.json();
  }, { refreshInterval: 240000, revalidateOnFocus: true });
  useEffect(() => {
    const update = () => { mutate(); };
    window.addEventListener("samaloop-auth-change", update);
    return () => window.removeEventListener("samaloop-auth-change", update);
  }, [mutate]);
  const logout = async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!response.ok) throw new Error("Logout failed");
      await mutate({ user: null }, false);
      router.replace(`${prefix}/${data?.user?.kind === "coach" ? "coach-login" : "login"}`); router.refresh();
    } catch { setError(locale === "en" ? "Could not sign out. Please try again." : "Belum dapat keluar. Silakan coba lagi."); }
    finally { setBusy(false); }
  };
  return (
    <div
      className={`d-flex flex-wrap align-items-center gap-2 ms-lg-3 mt-3 mt-lg-0 ${data?.user ? "" : styles.guestActions}`}
      style={{ fontSize: 13 }}
    >
      {data?.user ? (
        <>
          <Link
            className={`btn btn-sm d-inline-flex p-2 ${styles.accountButton}`}
            href={`${prefix}/${data.user.kind === "coach" ? "coach-account" : "account"}`}
            aria-label={profileLabel}
            title={profileLabel}
          >
            <TbUserCircle size={22} aria-hidden="true" />
          </Link>
          <button
            className="btn btn-sm btn-outline-secondary d-inline-flex p-2"
            type="button"
            disabled={busy}
            onClick={logout}
            aria-label={logoutLabel}
            title={logoutLabel}
          >
            <TbDoorExit size={22} aria-hidden="true" />
          </button>
        </>
      ) : (
        <>
          <Link className={`${styles.navAuthLink} ${styles.navSignIn}`} href={`${prefix}/login`} onClick={onNavigate}>
            {locale === "en" ? "Sign In" : "Masuk"}
          </Link>
          <Link className={`${styles.navAuthLink} ${styles.navRegister}`} href={`${prefix}/register`} onClick={onNavigate}>
            {locale === "en" ? "Sign Up" : "Daftar"}
          </Link>
        </>
      )}
      {error && <span role="alert">{error}</span>}
    </div>
  );
}
