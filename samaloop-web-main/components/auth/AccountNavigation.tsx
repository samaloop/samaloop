"use client";
import PendingButton from "@/components/PendingButton";
import usePendingAction from "@/hooks/usePendingAction";
import Link from "next/link";
import useSWR from "swr";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { FaUser } from "react-icons/fa6";
import { useLocale } from "@/context/LocaleContext";
import { COACH_SESSION_KEY, fetchWebSession } from "@/lib/coach/model";
import styles from "./Profile.module.css";

export default function AccountNavigation({ onNavigate }: { onNavigate?: () => void }) {
  const { locale } = useLocale();
  const en = locale === "en";
  const prefix = en ? "/en" : "";
  const profileLabel = en ? "My Profile" : "Profil Saya";
  const logoutLabel = en ? "Exit" : "Keluar";
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const { pending, start, finish } = usePendingAction<"logout">();
  const busy = pending !== null;
  const [error, setError] = useState("");
  const { data, mutate } = useSWR(COACH_SESSION_KEY, fetchWebSession, { refreshInterval: 240000, revalidateOnFocus: true });
  useEffect(() => {
    const update = () => { mutate(); };
    window.addEventListener("samaloop-auth-change", update);
    return () => window.removeEventListener("samaloop-auth-change", update);
  }, [mutate]);
  function openLogoutDialog(event: MouseEvent<HTMLButtonElement>) {
    setError("");
    event.currentTarget.focus({ preventScroll: true });
    dialog.current?.showModal();
  }

  async function logout() {
    if (!start("logout")) return;
    setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!response.ok) throw new Error("Logout failed");
      dialog.current?.close();
      onNavigate?.();
      await mutate({ user: null }, false);
      router.replace(`${prefix}/${data?.user?.kind === "coach" ? "coach-login" : "login"}`);
      router.refresh();
    } catch {
      setError(en ? "Could not sign out. Please try again." : "Belum dapat keluar. Silakan coba lagi.");
    } finally {
      finish();
    }
  }
  return (
    <div
      className={`d-flex flex-wrap align-items-center gap-2 ms-lg-3 mt-3 mt-lg-0 ${data?.user ? "" : styles.guestActions}`}
      style={{ fontSize: 13 }}
    >
      {data?.user ? (
        <>
          <Link
            className={styles.accountButton}
            href={`${prefix}/${data.user.kind === "coach" ? "coach-account" : "account"}`}
            aria-label={profileLabel}
            title={profileLabel}
            onClick={onNavigate}
          >
            <FaUser size={20} aria-hidden="true" />
          </Link>
          <button
            className={`${styles.navAuthLink} ${styles.logoutButton}`}
            type="button"
            disabled={busy}
            onClick={openLogoutDialog}
            aria-haspopup="dialog"
          >
            {logoutLabel}
          </button>
          <dialog
            ref={dialog}
            className={styles.logoutDialog}
            aria-labelledby="logout-title"
            aria-describedby="logout-description"
            onCancel={(event) => { if (busy) event.preventDefault(); }}
          >
            <h2 id="logout-title">{en ? "Sign out of Samaloop?" : "Keluar dari Samaloop?"}</h2>
            <p id="logout-description">
              {en ? "You’ll need to sign in again to access your account." : "Kamu perlu masuk lagi untuk mengakses akunmu."}
            </p>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.logoutActions}>
              <button
                type="button"
                disabled={busy}
                className={`${styles.navAuthLink} ${styles.logoutButton}`}
                onClick={() => dialog.current?.close()}
              >
                {en ? "No" : "Tidak"}
              </button>
              <PendingButton
                className={`${styles.navAuthLink} ${styles.navRegister}`}
                onClick={logout}
                pending={busy}
                pendingLabel={en ? "Signing out…" : "Sedang keluar…"}
              >
                {en ? "Yes, sign out" : "Ya, keluar"}
              </PendingButton>
            </div>
          </dialog>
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
    </div>
  );
}
