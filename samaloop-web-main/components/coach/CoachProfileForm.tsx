"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { FiUser } from "react-icons/fi";
import { contactFields, type CategoryField, type CoachOptions, type CoachProfile } from "@/lib/coach/model";
import profileStyles from "@/components/auth/Profile.module.css";
import styles from "./CoachAccount.module.css";

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function plainText(html: string) {
  return html.replace(/<br\s*\/?\s*>|<\/(?:p|li|div|h[1-6])\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
      if (!entity.startsWith("#")) return entities[entity] ?? match;
      const hex = entity[1].toLowerCase() === "x";
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : match;
    }).trim();
}

const categoryFields = [
  ["gender", "Jenis kelamin", "Gender"], ["age", "Usia", "Age"],
  ["hour", "Jam coaching", "Coaching hours"], ["year", "Tahun pengalaman", "Years of experience"],
  ["client", "Jumlah klien", "Number of clients"], ["methods", "Metode coaching", "Coaching method"],
] as const;
const groups = [
  ["specialities", "Spesialisasi", "Specialities"],
  ["clientTypes", "Tipe klien", "Client types"],
  ["prices", "Kisaran harga", "Price ranges"],
] as const;
type Language = "id" | "en";
const languageLabels = { id: "Bahasa Indonesia", en: "English" } as const;
const languages = ["id", "en"] as const;

type BilingualEditorProps = {
  locale: Language;
  title: string;
  help: string;
  fields: Record<Language, { name: string; example: string }>;
  initialValues: Record<Language, string>;
  maxLength: number;
};

const socialLabels = { linkedin: "LinkedIn", instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", linktree: "Linktree" };

function BilingualEditor({ locale, title, help, fields, initialValues, maxLength }: BilingualEditorProps) {
  const editorId = useId();
  const tabs = useRef<Record<Language, HTMLButtonElement | null>>({ id: null, en: null });
  const [activeLanguage, setActiveLanguage] = useState(locale);
  const [values, setValues] = useState(initialValues);
  const text = (id: string, en: string) => locale === "en" ? en : id;

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, language: Language) {
    let nextLanguage: Language;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        nextLanguage = language === "id" ? "en" : "id";
        break;
      case "Home":
        nextLanguage = "id";
        break;
      case "End":
        nextLanguage = "en";
        break;
      default:
        return;
    }
    event.preventDefault();
    setActiveLanguage(nextLanguage);
    tabs.current[nextLanguage]?.focus();
  }

  return <div className={styles.bilingualEditor}>
    <h3 id={`${editorId}-title`}>{title}</h3>
    <p id={`${editorId}-help`} className={styles.bilingualHelp}>{help}</p>
    <div className={styles.bilingualTabList} role="tablist" aria-labelledby={`${editorId}-title`}>
      {languages.map(language => {
        const active = activeLanguage === language;
        const filled = values[language].trim().length > 0;
        return <button
          key={language}
          ref={button => { tabs.current[language] = button; }}
          type="button"
          id={`${editorId}-tab-${language}`}
          role="tab"
          aria-selected={active}
          aria-controls={`${editorId}-panel-${language}`}
          tabIndex={active ? 0 : -1}
          onClick={() => setActiveLanguage(language)}
          onKeyDown={event => handleTabKey(event, language)}
        >
          <span lang={language}>{languageLabels[language]}</span>
          <small className={styles.bilingualStatus} data-filled={filled}>
            {filled ? text("Terisi", "Filled in") : text("Belum diisi", "Empty")}
          </small>
        </button>;
      })}
    </div>
    {languages.map(language => <div
      key={language}
      id={`${editorId}-panel-${language}`}
      role="tabpanel"
      aria-labelledby={`${editorId}-tab-${language}`}
      hidden={activeLanguage !== language}
    >
      <textarea
        name={fields[language].name}
        rows={6}
        maxLength={maxLength}
        lang={language}
        aria-label={`${title} · ${languageLabels[language]}`}
        aria-describedby={`${editorId}-help`}
        placeholder={fields[language].example}
        value={values[language]}
        onChange={event => {
          const value = event.target.value;
          setValues(current => ({ ...current, [language]: value }));
        }}
      />
    </div>)}
  </div>;
}

export default function CoachProfileForm({ initial, options, locale }: { initial: CoachProfile; options: CoachOptions; locale: Language }) {
  const router = useRouter();
  const emailSettings = useRef<HTMLDetailsElement>(null);
  const text = (id: string, en: string) => locale === "en" ? en : id;
  const [specialities, setSpecialities] = useState(initial.specialities);
  const [preview, setPreview] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailNotice, setEmailNotice] = useState("");
  const [emailError, setEmailError] = useState("");
  const [savedPhoto, setSavedPhoto] = useState(initial.photo);

  useEffect(() => {
    if (!photo) { setPreview(""); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const editText = {
    descriptionId: plainText(initial.description?.id || ""),
    descriptionEn: plainText(initial.description?.en || ""),
    awards: plainText(initial.awards),
    awards_en: plainText(initial.awards_en),
  };
  const storedSelection = (field: typeof groups[number][0]) => field === "specialities" ? specialities : initial[field];
  const optionName = (option: CoachOptions[CategoryField][number]) => typeof option.name === "string"
    ? option.name : option.name?.[locale] || option.name?.[locale === "id" ? "en" : "id"] || option.id;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const field = (name: string) => String(data.get(name) ?? "").trim();
    const changes: Record<string, unknown> = {};
    for (const key of ["name", "profession", "gender", "age", "hour", "year", "client"] as const) {
      if (field(key) !== initial[key]) changes[key] = field(key);
    }
    if (field("methods") !== (initial.methods[0] || "")) changes.methods = field("methods") ? [field("methods")] : [];
    for (const [key] of groups) {
      const selection = key === "specialities" ? specialities : data.getAll(key).map(String);
      if (selection.length !== initial[key].length || selection.some(value => !initial[key].includes(value))) changes[key] = selection;
    }
    if (specialities.length > 3) {
      setError(text("Pilih maksimal 3 spesialisasi sebelum menyimpan.", "Choose at most 3 specialities before saving."));
      return;
    }
    const contact = Object.fromEntries(contactFields.filter(key => field(key) !== initial.contact[key]).map(key => [key, field(key)]));
    if (Object.keys(contact).length) changes.contact = contact;
    for (const key of ["awards", "awards_en"] as const) {
      if (field(key) !== editText[key]) changes[key] = field(key);
    }
    const description = {
      ...(field("descriptionId") !== editText.descriptionId ? { id: field("descriptionId") } : {}),
      ...(field("descriptionEn") !== editText.descriptionEn ? { en: field("descriptionEn") } : {}),
    };
    if (Object.keys(description).length) changes.description = description;
    if (!Object.keys(changes).length && !photo) {
      setNotice(text("Profil sudah terbaru.", "Your profile is up to date."));
      return;
    }
    if (photo && photo.size > 4 * 1024 * 1024) {
      setError(text("Ukuran foto maksimal 4 MB.", "The maximum photo size is 4 MB."));
      return;
    }

    setBusy(true);
    const payload = new FormData();
    payload.set("changes", JSON.stringify(changes));
    if (photo) payload.set("photo", photo);
    try {
      const response = await fetch("/api/coach/profile", { method: "PATCH", body: payload });
      const result = await response.json();
      if (!response.ok) {
        const photoError = ["INVALID_PHOTO", "PHOTO_TOO_LARGE"].includes(result.error);
        const message = photoError ? text("Gunakan foto JPEG, PNG, atau WebP berukuran maksimal 4 MB.", "Choose a JPEG, PNG, or WebP photo up to 4 MB.")
          : result.error === "TOO_MANY_SPECIALITIES" ? text("Pilih maksimal 3 spesialisasi.", "Choose at most 3 specialities.")
          : result.error === "INVALID_COACH_PROFILE" ? text("Periksa kembali data profil, nomor telepon, dan tautan Anda.", "Check your profile details, phone number, and links.")
          : text("Profil belum bisa disimpan. Coba lagi.", "Could not save your profile. Please try again.");
        throw new Error(message);
      }
      if (result.photo) setSavedPhoto(result.photo);
      setPhoto(null);
      const input = form.elements.namedItem("photo") as HTMLInputElement;
      input.value = "";
      setNotice(text("Perubahan profil berhasil disimpan.", "Your profile changes have been saved."));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : text("Profil belum bisa disimpan.", "Could not save your profile."));
    } finally { setBusy(false); }
  }

  async function changeEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmailError("");
    setEmailNotice("");
    const email = String(new FormData(event.currentTarget).get("email") || "").trim().toLowerCase();
    if (email === initial.email.toLowerCase()) {
      setEmailError(text("Masukkan alamat email baru.", "Enter a new email address."));
      return;
    }
    setEmailBusy(true);
    try {
      const response = await fetch("/api/account/email", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, locale }),
      });
      if (!response.ok) throw new Error("Email request failed");
      setEmailNotice(text("Ikuti petunjuk konfirmasi di email. Setelah terverifikasi, gunakan alamat baru untuk masuk.", "Follow the confirmation instructions in your inbox. After verification, sign in with your new address."));
    } catch {
      setEmailError(text("Permintaan perubahan email belum bisa diproses. Coba lagi.", "Could not request the email change. Please try again."));
    } finally { setEmailBusy(false); }
  }

  return <>
    <form method="post" onSubmit={save} className={styles.form}>
      <fieldset className={styles.section} disabled={busy}>
        <legend>{text("Data diri", "Personal details")}</legend>
        <div className={styles.photoRow}>
          <div className={styles.avatar}>
            {preview || savedPhoto
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={preview || savedPhoto} alt={text("Foto profil", "Profile photo")} />
              : <FiUser size={38} aria-hidden="true" />}
          </div>
          <label>{text("Foto profil", "Profile photo")}
            <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setPhoto(event.target.files?.[0] || null)} />
            <small>{text("JPEG, PNG, atau WebP · maksimal 4 MB", "JPEG, PNG, or WebP · up to 4 MB")}</small>
          </label>
        </div>
        <div className={styles.grid}>
          <label>{text("Nama lengkap", "Full name")}<input name="name" defaultValue={initial.name} autoComplete="name" required minLength={2} maxLength={150} /></label>
          <label>{text("Profesi", "Profession")}<input name="profession" defaultValue={initial.profession} maxLength={250} /></label>
          {categoryFields.slice(0, 2).map(([field, id, en]) => <label key={field}>{text(id, en)}
            <select name={field} defaultValue={typeof initial[field] === "string" ? initial[field] : ""}>
              <option value="">{text("Pilih", "Select")}</option>
              {options[field].map(option => <option key={option.id} value={option.id}>{optionName(option)}</option>)}
            </select>
          </label>)}
          <label>{text("Nomor telepon", "Phone number")}<input name="phone" type="tel" autoComplete="tel" defaultValue={initial.contact.phone} maxLength={30} /></label>
          <label>{text("Email", "Email")}<input type="email" value={initial.email} readOnly /><small><a href="#coach-email" onClick={() => { if (emailSettings.current) emailSettings.current.open = true; }}>{text("Ubah email", "Change email")}</a></small></label>
        </div>
      </fieldset>

      <fieldset className={styles.section} disabled={busy}>
        <legend>{text("Pengalaman coaching", "Coaching experience")}</legend>
        <div className={styles.grid}>
          {categoryFields.slice(2).map(([field, id, en]) => <label key={field}>{text(id, en)}
            <select name={field} defaultValue={field === "methods" ? initial.methods[0] || "" : initial[field]}>
              <option value="">{text("Pilih", "Select")}</option>
              {options[field].map(option => <option key={option.id} value={option.id}>{optionName(option)}</option>)}
            </select>
          </label>)}
        </div>
        {groups.map(([field, id, en]) => <fieldset className={styles.checkGroup} key={field}>
          <legend>{text(id, en)}{field === "specialities" && <small>{specialities.length}/3</small>}</legend>
          <div className={styles.checks}>
            {options[field].map(option => (
              <label key={option.id}>
                {field === "specialities"
                  ? <input type="checkbox" checked={specialities.includes(option.id)}
                    disabled={specialities.length >= 3 && !specialities.includes(option.id)}
                    onChange={event => {
                      const checked = event.target.checked;
                      setSpecialities(current => checked ? [...current, option.id] : current.filter(value => value !== option.id));
                    }} />
                  : <input type="checkbox" name={field} value={option.id} defaultChecked={storedSelection(field).includes(option.id)} />}
                {optionName(option)}
              </label>
            ))}
          </div>
        </fieldset>)}
      </fieldset>

      <p className={styles.credentialNote}>
        <strong>{text("Kredensial", "Credentials")}</strong>
        {text(
          "Hanya admin Samaloop yang dapat mengubah kredensial pada profil Anda. Untuk mengajukan perubahan, hubungi admin Samaloop dan sertakan salinan sertifikat sebagai bukti.",
          "Only Samaloop admins can update the credentials on your profile. To request a change, contact the Samaloop admin team and provide a copy of your certificate.",
        )}
      </p>

      <fieldset className={styles.section} disabled={busy}>
        <legend>{text("Tentang saya", "About me")}</legend>
        <BilingualEditor
          locale={locale}
          title={text("Deskripsi profil", "Profile description")}
          help={text(
            "Tulis perkenalan yang sama dalam dua bahasa. Ceritakan siapa Anda, pengalaman coaching Anda, dan siapa yang biasa Anda bantu.",
            "Write the same introduction in both languages. Share who you are, your coaching experience, and who you usually help.",
          )}
          fields={{
            id: { name: "descriptionId", example: "Contoh: Saya membantu profesional yang ingin lebih percaya diri saat memimpin tim." },
            en: { name: "descriptionEn", example: "Example: I help professionals feel more confident when leading a team." },
          }}
          initialValues={{ id: editText.descriptionId, en: editText.descriptionEn }}
          maxLength={10000}
        />
        <BilingualEditor
          locale={locale}
          title={text("Penghargaan", "Awards")}
          help={text(
            "Cantumkan penghargaan yang sama dalam dua bahasa. Sertakan nama penghargaan, pemberi penghargaan, dan tahun penerimaan.",
            "List the same awards in both languages. Include each award’s name, the organization that presented it, and the year you received it.",
          )}
          fields={{
            id: { name: "awards", example: "Contoh: Penghargaan Coach Terbaik — Asosiasi Coaching, 2024" },
            en: { name: "awards_en", example: "Example: Coach of the Year — Coaching Association, 2024" },
          }}
          initialValues={{ id: editText.awards, en: editText.awards_en }}
          maxLength={5000}
        />
      </fieldset>

      <fieldset className={styles.section} disabled={busy}>
        <legend>{text("Media sosial", "Social media")}</legend>
        <div className={styles.grid}>
          {contactFields.filter(key => key !== "phone").map(field => <label key={field}>{socialLabels[field]}<input name={field} inputMode="url" placeholder="https://" defaultValue={initial.contact[field]} maxLength={500} /></label>)}
        </div>
      </fieldset>
      <div className={profileStyles.actions}>
        <button type="submit" className={profileStyles.primary} disabled={busy}>{busy ? text("Menyimpan…", "Saving…") : text("Simpan perubahan", "Save changes")}</button>
      </div>
      {notice && <p role="status" className={profileStyles.success}>{notice}</p>}
      {error && <p role="alert" className={profileStyles.error}>{error}</p>}
    </form>
    <details id="coach-email" ref={emailSettings} className={profileStyles.emailSettings}>
      <summary>{text("Ubah alamat email", "Change email address")}</summary>
      <form method="post" onSubmit={changeEmail}>
        <p>{text("Alamat email profil dan login berubah setelah alamat baru terverifikasi.", "Your profile and sign-in email will change after the new address is verified.")}</p>
        <label className={styles.emailLabel}>{text("Alamat email baru", "New email address")}<input type="email" name="email" autoComplete="email" maxLength={254} required /></label>
        <div><button className={profileStyles.outline} disabled={emailBusy}>{emailBusy ? text("Mengirim…", "Sending…") : text("Kirim konfirmasi", "Send confirmation")}</button></div>
        {emailNotice && <p role="status">{emailNotice}</p>}
        {emailError && <p role="alert" className={profileStyles.error}>{emailError}</p>}
      </form>
    </details>
  </>;
}
