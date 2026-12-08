"use client";

import { useState } from "react";
import { FiInfo, FiX } from "react-icons/fi";
import styles from "./CoachAccount.module.css";

export default function CoachCredentialNotice({ locale }: { locale: "id" | "en" }) {
  const [dismissed, setDismissed] = useState(false);
  const en = locale === "en";

  if (dismissed) return null;

  return (
    <aside className={styles.credentialNote} aria-labelledby="coach-credential-title">
      <FiInfo className={styles.credentialIcon} aria-hidden="true" />
      <div>
        <strong id="coach-credential-title">{en ? "Credentials" : "Kredensial"}</strong>
        <p>
          {en
            ? "Only Samaloop admins can update the credentials on your profile. To request a change, contact the Samaloop admin team and provide a copy of your certificate."
            : "Hanya admin Samaloop yang dapat mengubah kredensial pada profil Anda. Untuk mengajukan perubahan, hubungi admin Samaloop dan sertakan salinan sertifikat sebagai bukti."}
        </p>
      </div>
      <button
        type="button"
        className={styles.credentialClose}
        aria-label={en ? "Dismiss credentials notice" : "Tutup pemberitahuan kredensial"}
        onClick={() => setDismissed(true)}
      >
        <FiX aria-hidden="true" />
      </button>
    </aside>
  );
}
