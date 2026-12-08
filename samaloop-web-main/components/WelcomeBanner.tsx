"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FaBell } from "react-icons/fa6";
import { FiArrowRight, FiX } from "react-icons/fi";
import useSWR from "swr";

import { COACH_SESSION_KEY, fetchWebSession } from "@/lib/coach/model";
import styles from "./WelcomeBanner.module.css";

export default function WelcomeBanner({ locale }: { locale: "id" | "en" }) {
  const { data } = useSWR(COACH_SESSION_KEY, fetchWebSession);
  const user = data?.user;
  const dismissalKey = user ? `samaloop:welcome-dismissed:${user.id}` : null;
  const [visibleKey, setVisibleKey] = useState<string | null>(null);

  useEffect(() => {
    if (!dismissalKey) {
      setVisibleKey(null);
      return;
    }

    try {
      setVisibleKey(window.sessionStorage.getItem(dismissalKey) ? null : dismissalKey);
    } catch {
      setVisibleKey(dismissalKey);
    }
  }, [dismissalKey]);

  if (!user || !dismissalKey || visibleKey !== dismissalKey) return null;

  function dismiss(key: string) {
    setVisibleKey(null);
    try {
      window.sessionStorage.setItem(key, "1");
    } catch {
      // The banner still closes when browser storage is unavailable.
    }
    document.getElementById("home-title")?.focus({ preventScroll: true });
  }

  const en = locale === "en";
  const greeting = user.displayName
    ? (en ? `Welcome, ${user.displayName}!` : `Selamat datang, ${user.displayName}!`)
    : (en ? "Welcome to Samaloop!" : "Selamat datang di Samaloop!");
  const invitation = user.kind === "coach"
    ? (en ? "Explore the Samaloop directory and meet other coaches who lead coaching sessions." : "Jelajahi direktori Samaloop dan kenali coach lain yang memandu sesi coaching.")
    : (en ? "Ready for your next step? Find a coach who fits your goals and schedule a coaching session." : "Siap melangkah maju? Temukan coach yang sesuai dengan tujuanmu dan jadwalkan sesi coaching.");

  return (
    <aside id="welcome-banner" className={styles.banner} aria-labelledby="welcome-title">
      <span className={styles.icon} aria-hidden="true"><FaBell /></span>
      <p id="welcome-title" className={styles.title}>{greeting}</p>
      <p className={styles.message}>{invitation}</p>
      <Link className={styles.action} href={en ? "/en/search" : "/search"}>
        {en ? "Find a Coach" : "Cari Coach"} <FiArrowRight aria-hidden="true" />
      </Link>
      <button
        type="button"
        className={styles.close}
        aria-label={en ? "Dismiss welcome message" : "Tutup pesan sambutan"}
        onClick={() => dismiss(dismissalKey)}
      >
        <FiX aria-hidden="true" />
      </button>
    </aside>
  );
}
