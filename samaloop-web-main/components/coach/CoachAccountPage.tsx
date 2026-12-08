import Link from "next/link";
import { redirect } from "next/navigation";
import { FiCalendar, FiStar } from "react-icons/fi";
import { coachIdentity, historyPageSize, loadCoachHistory, loadCoachName, loadCoachProfile } from "@/lib/coach/server";
import profileStyles from "@/components/auth/Profile.module.css";
import CoachProfileForm from "./CoachProfileForm";
import CoachCredentialNotice from "./CoachCredentialNotice";
import CoachCampaignToggle from "./CoachCampaignToggle";
import styles from "./CoachAccount.module.css";

export type CoachSearchParams = { tab?: string; page?: string };

export default async function CoachAccountPage({ locale = "id", searchParams }: { locale?: string; searchParams: CoachSearchParams }) {
  const language = locale === "en" ? "en" : "id";
  const prefix = language === "en" ? "/en" : "";
  const text = (id: string, en: string) => language === "en" ? en : id;
  const tab = searchParams.tab === "sessions" || searchParams.tab === "reviews" ? searchParams.tab : "profile";
  const rawPage = Number(searchParams.page);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 && rawPage < 10_000 ? rawPage : 1;
  const base = `${prefix}/coach-account`;
  const tabs = [
    { id: "profile", label: text("Edit profil", "Edit profile") },
    { id: "sessions", label: text("Riwayat sesi", "Session history") },
    { id: "reviews", label: text("Ulasan", "Reviews") },
  ];
  const formatDate = (value: string | null) => {
    if (!value) return "—";
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "—";
    return new Intl.DateTimeFormat(language === "en" ? "en-GB" : "id-ID", {
      dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta",
    }).format(date) + " WIB";
  };

  let identity;
  try { identity = await coachIdentity(); }
  catch {
    return <main className={`container ${profileStyles.page}`}>
      <p className={profileStyles.error} role="alert">{text("Akun coach belum dapat dimuat. Coba lagi.", "Could not load your coach account. Please try again.")}</p>
    </main>;
  }
  if (!identity) redirect(`${prefix}/coach-login`);
  if (!identity.profileId) redirect(`${prefix}/account`);

  const [profile, history, historyCoachName] = await Promise.all([
    tab === "profile" ? loadCoachProfile(identity.profileId, identity.user.email || "").catch(() => null) : null,
    tab !== "profile" ? loadCoachHistory(identity.profileId, tab, page).catch(() => null) : null,
    tab !== "profile" ? loadCoachName(identity.profileId).catch(() => "") : "",
  ]);
  const coachName = (profile?.values.name ?? historyCoachName).trim();
  const greeting = coachName ? text(`Halo Coach, ${coachName}!`, `Hello Coach, ${coachName}!`) : text("Halo!", "Hello!");
  const lastPage = Math.max(1, Math.ceil((history?.count ?? 0) / historyPageSize));
  if (history && page > lastPage) redirect(`${base}?tab=${tab}&page=${lastPage}`);

  return <main className={`container ${profileStyles.page}`}>
    <header className={profileStyles.heading}>
      <div><h1>{greeting}</h1>
        <p>{text("Kelola profil, lihat sesi coaching, dan baca ulasan.", "Manage your profile, view your coaching sessions, and read your reviews.")}</p></div>
    </header>
    {tab === "profile" && <CoachCredentialNotice locale={language} />}
    {tab === "profile" && profile && <CoachCampaignToggle initialActive={profile.values.campaignActive} locale={language} />}
    <nav className={`${profileStyles.tabs} ${styles.tabs}`} aria-label={text("Akun Coach", "Coach Account")}>
      {tabs.map(item => <Link key={item.id} href={item.id === "profile" ? base : `${base}?tab=${item.id}`} aria-current={tab === item.id ? "page" : undefined}>{item.label}</Link>)}
    </nav>
    {tab === "profile" && profile && <CoachProfileForm initial={profile.values} options={profile.options} locale={language} />}
    {tab === "sessions" && history && <>
      <div className={profileStyles.historyIntro}><h2>{text("Riwayat sesi coaching", "Coaching session history")}</h2></div>
      {!history.sessions.length && <div className={profileStyles.empty}><FiCalendar size={32} aria-hidden="true" /><h3>{text("Belum ada sesi coaching", "No coaching sessions yet")}</h3></div>}
      {history.sessions.map(session => {
        const status = session.status === "COMPLETED" ? { label: text("Selesai", "Completed"), style: profileStyles.completed }
          : session.status === "CANCELLED" ? { label: text("Dibatalkan", "Cancelled"), style: profileStyles.cancelled }
          : session.status === "PAID_UNSCHEDULED" ? { label: text("Dibayar · belum ada jadwal", "Paid · no schedule recorded"), style: profileStyles.waiting }
          : session.status === "WAITING_SCHEDULE" ? { label: text("Menunggu jadwal", "Awaiting scheduling"), style: profileStyles.waiting }
          : { label: session.status === "SCHEDULED" ? text("Terjadwal", "Scheduled") : session.status || text("Status belum tersedia", "Status unavailable"), style: profileStyles.waiting };
        return <article className={profileStyles.card} key={session.id}>
          <div className={profileStyles.cardHeading}><h3>{session.client_name || text("Sesi coaching", "Coaching session")}</h3><span className={`${profileStyles.badge} ${status.style}`}>{status.label}</span></div>
          <div className={profileStyles.bookingDate}><FiCalendar aria-hidden="true" /><div>
            <span>{session.session_date ? text("Jadwal sesi", "Session scheduled for") : text("Sesi di pesan pada", "Session booked on")}</span>
            <strong>{formatDate(session.session_date || session.created_at)}</strong>
          </div></div>
        </article>;
      })}
    </>}
    {tab === "reviews" && history && <>
      <div className={profileStyles.historyIntro}><h2>{text("Ulasan yang diterima", "Reviews received")}</h2></div>
      {!history.reviews.length && <div className={profileStyles.empty}><FiStar size={32} aria-hidden="true" /><h3>{text("Belum ada ulasan", "No reviews yet")}</h3></div>}
      {history.reviews.map(review => <article className={profileStyles.card} key={review.review_id}>
        <div className={profileStyles.cardHeading}><h3>{review.reviewer_name ?? text("Anonim", "Anonymous")}</h3></div>
        <p className={profileStyles.reference}>{formatDate(review.timestamp && !/(Z|[+-]\d{2}:\d{2})$/i.test(review.timestamp) ? review.timestamp + "Z" : review.timestamp)}</p>
        {review.description && <p className={styles.reviewBody}>{review.description}</p>}
      </article>)}
    </>}
    {history && lastPage > 1 && <nav className={profileStyles.pagination} aria-label={text("Halaman riwayat", "History pages")}>
      {page > 1 ? <Link className={profileStyles.outline} href={`${base}?tab=${tab}&page=${page - 1}`}>{text("Sebelumnya", "Previous")}</Link> : <span />}
      <span>{page} / {lastPage}</span>
      {page < lastPage ? <Link className={profileStyles.outline} href={`${base}?tab=${tab}&page=${page + 1}`}>{text("Berikutnya", "Next")}</Link> : <span />}
    </nav>}
    {!profile && !history && <p className={profileStyles.error} role="alert">{text("Data belum dapat dimuat. Coba lagi.", "Could not load your data. Please try again.")}</p>}
  </main>;
}
