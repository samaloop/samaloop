"use client";

import { useState } from "react";
import styles from "./CoachAccount.module.css";

export default function CoachCampaignToggle({ initialActive, locale }: {
  initialActive: boolean | null;
  locale: "id" | "en";
}) {
  const en = locale === "en";
  const [active, setActive] = useState(initialActive === true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const available = initialActive !== null;

  async function toggle() {
    if (!available || saving) return;
    const next = !active;
    setSaving(true);
    setError(false);
    const payload = new FormData();
    payload.set("changes", JSON.stringify({ campaignActive: next }));
    try {
      const response = await fetch("/api/coach/profile", { method: "PATCH", body: payload });
      if (!response.ok) throw new Error("Campaign setting could not be saved");
      setActive(next);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.campaignSetting} aria-labelledby="coach-campaign-title">
      <div>
        <h2 id="coach-campaign-title">{en ? "Campaign Participant" : "Peserta Campaign"}</h2>
        <p id="coach-campaign-help" className={styles.campaignHelp}>
          {en ? "Show the blue campaign tag on your profile and coach card." : "Tampilkan tag campaign biru di profil dan kartu coach Anda."}
        </p>
      </div>
      <div className={styles.campaignControl}>
        <button
          type="button"
          role="switch"
          className={styles.campaignSwitch}
          aria-checked={active}
          aria-labelledby="coach-campaign-title"
          aria-describedby="coach-campaign-help"
          aria-disabled={!available || saving}
          onClick={toggle}
        >
          <span aria-hidden="true" />
        </button>
        <small role="status">
          {!available ? (en ? "Unavailable" : "Belum tersedia")
            : saving ? (en ? "Saving…" : "Menyimpan…")
            : active ? (en ? "On" : "Aktif") : (en ? "Off" : "Nonaktif")}
        </small>
      </div>
      {error && <p className={styles.campaignError} role="alert">
        {en ? "The campaign setting could not be saved. Please try again." : "Status campaign belum berhasil disimpan. Coba lagi."}
      </p>}
    </section>
  );
}
