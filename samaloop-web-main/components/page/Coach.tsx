"use client";

import PendingButton from "@/components/PendingButton";
import RetryButton from "@/components/RetryButton";
import Image from "next/image";
import { useRef, useEffect, useState, type KeyboardEvent } from "react";
import useSWR from "swr";
import axios from "axios";
import { GoHome } from "react-icons/go";
import { FiClock, FiCreditCard, FiUsers, FiShare2, FiUser } from "react-icons/fi";
import { FaChalkboardTeacher } from "react-icons/fa";
import { FaLinkedin, FaSquareInstagram, FaTiktok, FaFacebook } from "react-icons/fa6";
import { SiLinktree } from "react-icons/si";
import { useLocale } from "@/context/LocaleContext";
import LocalizedLink from "@/components/LocalizedLink";
import useBookingAccess from "@/hooks/useBookingAccess";
import { COACH_SESSION_KEY, type WebSession } from "@/lib/coach/model";
import CoachingModal from "@/components/CoachingModal";
import CoachCampaignTag from "@/components/CoachCampaignTag";
import styles from "./Coach.module.css";

type Localized = string | { id?: string; en?: string } | null;
type Category = { name?: Localized };
type Credential = { name?: string; abbreviation?: string; logo?: string };
type Review = { review_id: number; description?: string; reviewer_name: string | null; timestamp?: string };
type CoachProfile = {
  id: string; name?: string; photo?: string; profession?: string;
  campaign_active?: boolean;
  description?: Localized; method_info?: Localized; awards?: string; awards_en?: string;
  credential?: Credential; hour?: Category; client?: Category; price?: Category;
  contact?: Record<string, string>; consultation_fee?: number;
  profile_other_credentials?: { credential?: Credential }[];
  profile_methods?: { method?: Category }[];
  profile_client_types?: { client_type?: Category }[];
  profile_specialities?: { speciality?: Category }[];
  profile_prices?: { price?: Category & { id?: string } }[];
  reviews?: Review[];
};
const fetcher = (url: string) => axios.get(url).then(res => res.data);
const socialLinks = [
  { key: "instagram", label: "Instagram", Icon: FaSquareInstagram },
  { key: "linkedin", label: "LinkedIn", Icon: FaLinkedin },
  { key: "facebook", label: "Facebook", Icon: FaFacebook },
  { key: "tiktok", label: "TikTok", Icon: FaTiktok },
  { key: "linktree", label: "Linktree", Icon: SiLinktree },
];
const safeUrl = (value?: string) => {
  if (!value) return null;
  try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) ? url.href : null; }
  catch { return null; }
};

export default function Coach({ slug }: { slug: string }) {
  const { locale } = useLocale();
  const en = locale === "en";
  const label = (id: string, english: string) => en ? english : id;
  const localized = (value?: Localized): string => typeof value === "string" ? value : value?.[en ? "en" : "id"] || value?.[en ? "id" : "en"] || "";
  const { data, error, isLoading, mutate } = useSWR<{ data: CoachProfile[]; error?: unknown }>("/api/coachs/detail/" + encodeURIComponent(slug), fetcher);
  const coach = data?.data?.[0];
  const { data: session } = useSWR<WebSession>(COACH_SESSION_KEY, fetcher);
  const canBook = Boolean(session) && session?.user?.kind !== "coach";
  const [tab, setTab] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { requestBooking, checking: checkingBooking, error: bookingError } = useBookingAccess(() => setIsModalOpen(true), locale);
  const resumedBooking = useRef(false);
  useEffect(() => {
    if (coach && canBook && !resumedBooking.current && new URLSearchParams(window.location.search).get("book") === "1") {
      resumedBooking.current = true;
      void requestBooking();
    }
  }, [coach, canBook, requestBooking]);
  const [shareStatus, setShareStatus] = useState("");
  const shareTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(shareTimer.current), []);
  useEffect(() => { setTab(0); setIsModalOpen(false); setShareStatus(""); }, [slug]);
  const share = async () => {
    try { await navigator.clipboard.writeText(window.location.href); setShareStatus(label("Tautan berhasil disalin!", "Link copied!")); }
    catch { setShareStatus(label("Tautan tidak dapat disalin. Salin dari bilah alamat.", "Could not copy link. Copy it from your address bar.")); }
    clearTimeout(shareTimer.current);
    shareTimer.current = setTimeout(() => setShareStatus(""), 4000);
  };
  const tabs = ["Overview", "About Coach", "Review"];
  const moveTab = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault(); setTab(next); document.getElementById(`coach-tab-${next}`)?.focus();
  };
  if (error || data?.error) return <main className={`container ${styles.state}`}><p role="alert">{label("Profil belum dapat dimuat.", "Unable to load this profile.")}</p><RetryButton className={styles.outlineButton} retry={mutate} en={en} /></main>;
  if (isLoading) return <main className={`container ${styles.state}`} aria-busy="true"><div className="spinner-border" role="status"><span className="visually-hidden">{label("Memuat profil…", "Loading profile…")}</span></div></main>;
  if (!coach) return <main className={`container ${styles.state}`}>{label("Coach tidak ditemukan.", "Coach not found.")}</main>;
  const credentials = [coach.credential, ...(coach.profile_other_credentials ?? []).map(item => item.credential)].filter((item): item is Credential => Boolean(item)).filter((item, index, list) => list.findIndex(other => (other.name || other.abbreviation || other.logo) === (item.name || item.abbreviation || item.logo)) === index);
  const methods = (coach.profile_methods ?? []).map(item => localized(item.method?.name)).filter(Boolean);
  const clients = (coach.profile_client_types ?? []).map(item => localized(item.client_type?.name)).filter(Boolean);
  const specialities = (coach.profile_specialities ?? []).map(item => localized(item.speciality?.name)).filter(Boolean);
  const prices = (coach.profile_prices ?? []).map(item => localized(item.price?.name)).filter(Boolean);
  if (!prices.length && localized(coach.price?.name)) prices.push(localized(coach.price?.name));
  const socials = socialLinks.filter(item => safeUrl(coach.contact?.[item.key]));
  const reviews = [...(coach.reviews ?? [])].sort((a, b) => (b.timestamp || "").localeCompare(a.timestamp || ""));
  const biography = localized(coach.description);
  const approach = localized(coach.method_info);
  const awards = en ? coach.awards_en || coach.awards : coach.awards || coach.awards_en;
  const unavailable = label("Belum tersedia", "Not available");

  return <main className={`container ${styles.page}`}>
    <nav aria-label="Breadcrumb" className={styles.breadcrumb}><LocalizedLink href="/" aria-label={label("Beranda", "Home")}><GoHome size={19} /></LocalizedLink><span aria-hidden="true">/</span><span aria-current="page">{coach.name}{credentials.some(item => item.abbreviation) && `, ${credentials.map(item => item.abbreviation).filter(Boolean).join(", ")}`}</span></nav>
    <header className={styles.header}>
      <div className={styles.photo}>{coach.photo ? <Image src={coach.photo} alt={coach.name || label("Foto coach", "Coach photo")} fill priority sizes="(max-width: 575px) 120px, 200px" /> : <FiUser size={70} aria-hidden="true" />}</div>
      <div className={styles.identity}><h1>{label("Halo Saya,", "Hello, I am")} {coach.name}</h1>
        {coach.campaign_active === true && <div className="mb-2"><CoachCampaignTag locale={locale} /></div>}
        {coach.profession && <p className={styles.profession}>{coach.profession}</p>}
        <div className={styles.credentials}>{credentials.filter(item => item.logo).map((item, index) => <Image key={item.name || item.abbreviation || index} src={item.logo!} alt={item.name || item.abbreviation || label("Kredensial coach", "Coach credential")} width={90} height={40} className={styles.credentialLogo} />)}</div>
      </div>
      <button className={styles.share} onClick={share} aria-label={label("Salin tautan profil", "Copy profile link")} title={label("Bagikan profil", "Share profile")}><FiShare2 size={19} /></button>
    </header>
    <p className={styles.shareStatus} role="status">{shareStatus}</p>
    <div className={styles.tabs} role="tablist" aria-label={label("Informasi coach", "Coach information")}>{tabs.map((title, index) => <button key={title} id={`coach-tab-${index}`} role="tab" aria-selected={tab === index} aria-controls={`coach-panel-${index}`} tabIndex={tab === index ? 0 : -1} onKeyDown={event => moveTab(event, index)} onClick={() => setTab(index)} className={tab === index ? styles.activeTab : ""}>{title}</button>)}</div>
    <section id="coach-panel-0" role="tabpanel" aria-labelledby="coach-tab-0" hidden={tab !== 0} tabIndex={0} className={styles.panel}>
      <h2 className={styles.smallTitle}>{label("Spesialisasi", "Specialities")}</h2>
      <div className={styles.badges}>{specialities.length ? specialities.map((name, index) => <span key={`${name}-${index}`}>{name}</span>) : <p className={styles.muted}>{unavailable}</p>}</div>
      <dl className={styles.facts}>
        <div><dt>{label("Total Jam Coaching", "Total Coaching Hours")}</dt><dd><FiClock aria-hidden="true" /><span>{localized(coach.hour?.name) || unavailable}</span></dd></div>
        <div><dt>{label("Total Klien", "Total Clients")}</dt><dd><FiUsers aria-hidden="true" /><span>{localized(coach.client?.name) || unavailable}</span></dd></div>
        <div><dt>{label("Metode Sesi", "Session Methods")}</dt><dd><FaChalkboardTeacher aria-hidden="true" /><span>{methods.join(", ") || unavailable}</span></dd></div>
        <div><dt>{label("Jenis Klien", "Client Types")}</dt><dd>{clients.length ? <ul>{clients.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}</ul> : unavailable}</dd></div>
        {prices.length > 0 && <div><dt>{label("Biaya coaching", "Coaching fee")}</dt><dd><FiCreditCard aria-hidden="true" /><span>{prices.join(" · ")}</span></dd></div>}
      </dl>
      {canBook && <PendingButton className={styles.bookButton} pending={checkingBooking} pendingLabel={label("Memeriksa profil…", "Checking profile…")} onClick={requestBooking}>{label("Jadwalkan Sesi Pertemuan", "Schedule a Session")}</PendingButton>}
      {bookingError && <p role="alert">{bookingError}</p>}
      {!!socials.length && <div className={styles.socialSection}><h2 className={styles.smallTitle}>{label("Sosial Media Coach", "Coach Social Media")}</h2><div className={styles.socials}>{socials.map(({ key, label: title, Icon }) => <a key={key} href={safeUrl(coach.contact?.[key])!} target="_blank" rel="noopener noreferrer" aria-label={title}><Icon size={26} /></a>)}</div></div>}
      <div className={styles.help}><h2 className={styles.smallTitle}>{label("Ada pertanyaan atau kendala? Hubungi kami", "Questions or need help? Contact us")}</h2><a className={styles.outlineButton} href="https://wa.me/6285770916736?text=Halo%20Admin%20Samaloop,%0ASaya%20mau%20bertanya%20tentang%20layanan%20coaching." target="_blank" rel="noopener noreferrer">Admin Samaloop</a></div>
    </section>
    <section id="coach-panel-1" role="tabpanel" aria-labelledby="coach-tab-1" hidden={tab !== 1} tabIndex={0} className={`${styles.panel} ${styles.about}`}>
      {biography ? <div className={styles.richText} dangerouslySetInnerHTML={{ __html: biography }} /> : <p className={styles.muted}>{label("Deskripsi coach belum tersedia.", "This coach has not added a biography yet.")}</p>}
      {approach && <div className={styles.aboutSection}><h2>{label("Metode Coaching", "Coaching Approach")}</h2><div className={styles.richText} dangerouslySetInnerHTML={{ __html: approach }} /></div>}
      {!!credentials.length && <div className={styles.aboutSection}><h2>{label("Kredensial", "Credentials")}</h2><ul>{credentials.map((item, index) => <li key={item.name || item.abbreviation || index}>{item.name || item.abbreviation}{item.name && item.abbreviation && ` (${item.abbreviation})`}</li>)}</ul></div>}
      {awards && <div className={styles.aboutSection}><h2>{label("Penghargaan", "Awards")}</h2><div className={styles.richText} dangerouslySetInnerHTML={{ __html: awards }} /></div>}
    </section>
    <section id="coach-panel-2" role="tabpanel" aria-labelledby="coach-tab-2" hidden={tab !== 2} tabIndex={0} className={styles.panel}>
      {reviews.length ? <div className={styles.reviews}>{reviews.map(review => (
        <article key={review.review_id} className={styles.review}>
          <div className={styles.reviewer}>
            <span className={styles.avatar}><FiUser size={20} aria-hidden="true" /></span>
            <strong>{review.reviewer_name ?? label("Anonim", "Anonymous")}</strong>
          </div>
          {review.description && <p>{review.description}</p>}
          {review.timestamp && !Number.isNaN(Date.parse(review.timestamp)) && (
            <time dateTime={review.timestamp}>{new Intl.DateTimeFormat(en ? "en-GB" : "id-ID", { dateStyle: "medium" }).format(new Date(review.timestamp))}</time>
          )}
        </article>
      ))}</div> : <div className={styles.empty}><FiUsers size={32} aria-hidden="true" /><h2>{label("Belum ada ulasan", "No reviews yet")}</h2><p>{label("Ulasan untuk coach ini akan ditampilkan di sini.", "Reviews for this coach will appear here.")}</p></div>}
    </section>
    <CoachingModal isOpen={canBook && isModalOpen} onClose={() => setIsModalOpen(false)} coach={coach} locale={locale} />
  </main>;
}
