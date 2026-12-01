"use client";
import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import {
  FiArrowRight,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiEdit2,
  FiMessageCircle,
  FiStar,
  FiUser,
} from "react-icons/fi";
import {
  PROFILE_FIELD_LIMITS,
  missingProfileFields,
  type PublicProfile,
} from "@/lib/booking/profile";
import { formatProfilePhoneInput, parseProfilePhoneInput, phoneCountries, phoneCountryCode, type ProfilePhoneInput } from "@/lib/booking/phone-input";
import { safeReturnPath } from "@/lib/auth/config";
import styles from "./Profile.module.css";

type Payment = {
  id: string;
  status: string;
  amount: number;
  payment_link: string | null;
  created_at: string;
  paid_at: string | null;
};
type Session = {
  id: string;
  status: string;
  session_date: string | null;
  cancellation_reason: string | null;
  reviews: { review_id: number; score: number; description: string }[];
};
type Booking = {
  id: string;
  created_at: string;
  payment_status: string;
  profiles: { id: string; name: string; slug: string } | null;
  payments: Payment[];
  coaching_sessions: Session[];
};
const emptyProfile: PublicProfile = {
  nama_lengkap: "",
  nomor_telpon: "",
  jenis_kelamin: "",
  alamat_domisili: "",
  peran_saat_ini: "",
  organisasi_perusahaan: "",
};
const paidStatuses = ["PAID", "SETTLED", "SUCCESS"];
const historyStatus = (booking: Booking) =>
  booking.coaching_sessions[0]?.status ||
  (booking.payments.some((payment) => paidStatuses.includes(payment.status))
    ? "WAITING_SCHEDULE"
    : "UNPAID");
const safePaymentUrl = (value: string | null) => {
  try {
    const url = new URL(value || "");
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
};

export default function ProfileDashboard({
  email,
  initialProfile,
  locale,
  profileError,
}: {
  email: string;
  initialProfile: PublicProfile | null;
  locale: string;
  profileError: boolean;
}) {
  const en = locale === "en";
  const prefix = en ? "/en" : "";
  const text = (id: string, english: string) => (en ? english : id);
  const params = useSearchParams();
  const router = useRouter();
  const [tab, setTab] = useState(
    params.get("tab") === "history" ? "history" : "profile",
  );
  const [profile, setProfile] = useState<PublicProfile>({
    ...emptyProfile,
    ...initialProfile,
  });
  const [phone, setPhone] = useState(() => parseProfilePhoneInput(initialProfile?.nomor_telpon ?? null));
  const countryOptions = useMemo(() => {
    const language = en ? "en" : "id";
    const names = new Intl.DisplayNames([language], { type: "region" });
    const sorted = phoneCountries.filter(country => country !== "ID")
      .map(country => ({ country, name: names.of(country) ?? country }))
      .sort((a, b) => a.name.localeCompare(b.name, language));
    return [{ country: "ID" as const, name: names.of("ID") ?? "Indonesia" }, ...sorted];
  }, [en]);
  const [savedProfile, setSavedProfile] = useState(initialProfile);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState("ALL");
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const next = params.has("next")
    ? safeReturnPath(params.get("next"), `${prefix}/search`)
    : null;
  const missing = missingProfileFields(savedProfile);
  const fieldNames: Record<string, string> = {
    nama_lengkap: text("nama lengkap", "full name"),
    nomor_telpon: text("nomor telepon", "phone number"),
    alamat_domisili: text("domisili", "domicile"),
  };
  const fetcher = async (url: string) => {
    const response = await fetch(url, { cache: "no-store" });
    if (response.status === 401) {
      router.replace(
        `${prefix}/login?next=${encodeURIComponent(`${prefix}/account?tab=history`)}`,
      );
      throw new Error("AUTH_REQUIRED");
    }
    if (!response.ok) throw new Error("HISTORY_UNAVAILABLE");
    return response.json();
  };
  const {
    data: history,
    error: historyError,
    isLoading,
    mutate,
  } = useSWR<{ bookings: Booking[]; hasMore: boolean }>(
    tab === "history" ? `/api/account/history?page=${page}` : null,
    fetcher,
    { refreshInterval: 30000 },
  );
  useEffect(() => {
    if (error || message) statusRef.current?.focus();
  }, [error, message]);
  const request = async (url: string, method: string, body: object) => {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.status === 401) {
      router.push(
        `${prefix}/login?next=${encodeURIComponent(`${prefix}/account`)}`,
      );
      throw new Error(text("Silakan masuk kembali.", "Please sign in again."));
    }
    const result = await response.json();
    if (!response.ok) {
      switch (result.error) {
        case "INVALID_PROFILE_NAME":
          throw new Error(text("Masukkan nama lengkap dengan minimal 2 karakter.", "Enter a full name with at least 2 characters."));
        case "INVALID_PROFILE_PHONE":
          throw new Error(text(
            "Periksa kode negara dan nomor telepon atau WhatsApp Anda.",
            "Check your country code and phone or WhatsApp number.",
          ));
        case "PROFILE_UNAVAILABLE":
        case "PROFILE_SAVE_FAILED":
          throw new Error(text("Profil belum dapat disimpan. Coba lagi dalam beberapa saat.", "Your profile couldn’t be saved. Try again in a moment."));
        case "SESSION_NOT_STARTED":
          throw new Error(text(
            "Sesi belum dimulai. Selesaikan sesi sebelum menulis ulasan.",
            "Your session has not started. Finish the session before reviewing.",
          ));
        default:
          throw new Error(text(
            "Perubahan belum dapat disimpan. Periksa data Anda dan coba lagi.",
            "We couldn’t save your changes. Check your details and try again.",
          ));
      }
    }
    return result;
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await request("/api/account/profile", "PATCH", {
        ...profile,
        nomor_telpon: formatProfilePhoneInput(phone),
      });
      setProfile(result.profile);
      setSavedProfile(result.profile);
      setMessage(
        text(
          "Informasi profil berhasil disimpan.",
          "Your profile has been saved.",
        ),
      );
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const complete = async (
    event: FormEvent<HTMLFormElement>,
    sessionId: string,
  ) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    const values = new FormData(event.currentTarget);
    try {
      await request("/api/account/complete", "POST", {
        sessionId,
        score: Number(values.get("score")),
        review: values.get("review"),
        confirmed: values.get("confirmed") === "on",
      });
      setReviewing(null);
      setMessage(
        text(
          "Terima kasih! Ulasan tersimpan dan sesi ditandai selesai.",
          "Thank you! Your review is saved and the session is completed.",
        ),
      );
      await mutate();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const changeEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setEmailBusy(true);
    setError("");
    setMessage("");
    try {
      await request("/api/account/email", "POST", { email: newEmail, locale });
      setNewEmail("");
      setMessage(
        text(
          "Periksa email lama dan baru Anda untuk mengonfirmasi perubahan. Email saat ini tetap digunakan sampai verifikasi selesai.",
          "Check your current and new inboxes to confirm the change. Your current email remains in use until verification is complete.",
        ),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEmailBusy(false);
    }
  };
  const date = (value: string, withTime = false) => {
    if (!value || Number.isNaN(Date.parse(value))) return "—";
    return new Intl.DateTimeFormat(en ? "en-GB" : "id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "long",
      ...(withTime ? { timeStyle: "short" as const } : {}),
    }).format(new Date(value));
  };
  const switchTab = (value: string) => {
    setTab(value);
    setError("");
    setMessage("");
    setReviewing(null);
  };
  const tabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const value =
        event.key === "Home"
          ? "profile"
          : event.key === "End"
            ? "history"
            : tab === "profile"
              ? "history"
              : "profile";
      switchTab(value);
      document.getElementById(`profile-tab-${value}`)?.focus();
    }
  };
  return (
    <main className={`container ${styles.page}`}>
      <header className={styles.heading}>
        <div>
          <h1>{text("Pengaturan Profil", "Profile Settings")}</h1>
        </div>
        <Link href={`${prefix}/search`} className={styles.findCoach}>
          {text("Cari Coach", "Find a Coach")} <FiArrowRight />
        </Link>
      </header>
      <div
        role="tablist"
        aria-label={text("Pengaturan akun", "Account settings")}
        className={styles.tabs}
      >
        {[
          ["profile", text("Informasi Pribadi", "Personal Information")],
          ["history", text("Riwayat Booking", "Booking History")],
        ].map(([value, title]) => (
          <button
            key={value}
            id={`profile-tab-${value}`}
            role="tab"
            aria-selected={tab === value}
            aria-controls={`profile-panel-${value}`}
            tabIndex={tab === value ? 0 : -1}
            onKeyDown={tabKey}
            onClick={() => switchTab(value)}
          >
            {title}
          </button>
        ))}
      </div>
      {(error || message) && (
        <p
          ref={statusRef}
          tabIndex={-1}
          role={error ? "alert" : "status"}
          className={error ? styles.error : styles.success}
        >
          {error || message}
        </p>
      )}
      <section
        id="profile-panel-profile"
        role="tabpanel"
        aria-labelledby="profile-tab-profile"
        hidden={tab !== "profile"}
        className={styles.personal}
      >
        <div className={styles.profileIntro}>
          <div className={styles.avatar}>
            <FiUser size={54} aria-hidden="true" />
          </div>
          <div>
            <h2>
              {savedProfile?.nama_lengkap ||
                text("Profil Anda", "Your Profile")}
            </h2>
            <p>
              <FiCheckCircle />
              {text("Email terverifikasi", "Email verified")}
            </p>
          </div>
        </div>
        {profileError && (
          <p className={styles.error} role="alert">
            {text(
              "Profil belum dapat dimuat. Muat ulang halaman sebelum menyimpan perubahan.",
              "Your profile could not be loaded. Reload the page before saving changes.",
            )}
          </p>
        )}
        {/* {missing.length > 0 ? (
          <div className={styles.completion}>
            <strong>
              {text(
                "Lengkapi profil untuk melakukan booking",
                "Complete your profile to book a session",
              )}
            </strong>
            <p>
              {text("Tambahkan", "Add your")}{" "}
              {missing.map((field) => fieldNames[field]).join(", ")}.{" "}
              {text(
                "Data ini akan otomatis mengisi formulir booking Anda.",
                "These details will automatically fill your booking form.",
              )}
            </p>
          </div>
        ) : (
          <div className={styles.ready}>
            <FiCheckCircle />
            {text(
              "Profil lengkap. Anda siap melakukan booking.",
              "Your profile is complete. You’re ready to book.",
            )}
          </div>
        )} */}
        <form onSubmit={save} className={styles.form}>
          <label htmlFor="profile-name">
            {text("Nama Lengkap", "Full Name")} <span>*</span>
            <div className={styles.inputRow}>
              <input
                id="profile-name"
                required
                minLength={2}
                maxLength={PROFILE_FIELD_LIMITS.nama_lengkap}
                autoComplete="name"
                value={profile.nama_lengkap}
                onChange={(event) =>
                  setProfile({ ...profile, nama_lengkap: event.target.value })
                }
              />
              <FiEdit2 aria-hidden="true" />
            </div>
          </label>
          <div className={styles.field}>
            <label htmlFor="profile-email">
              {text("Alamat Email", "Email Address")}
            </label>
            <input
              id="profile-email"
              type="email"
              value={email}
              readOnly
              className={styles.email}
            />
            <small>
              {text(
                "Email perubahan perlu diverifikasi melalui pengaturan di bawah.",
                "Email changes must be verified using the setting below.",
              )}
            </small>
          </div>
          <div className={styles.field}>
            <label htmlFor="profile-phone">
              {text("Nomor Telepon / WhatsApp", "Phone / WhatsApp Number")}{" "}
              <span>*</span>
            </label>
            <div className={styles.inputRow}>
              <select
                className={styles.phoneCountry}
                aria-label={text("Kode negara", "Country calling code")}
                value={phone.country}
                onChange={event => {
                  const country = event.target.value as ProfilePhoneInput["country"];
                  setPhone(current => ({
                    country,
                    number: current.country ? current.number : "",
                  }));
                }}
              >
                {!phone.country && <option value="">{text("Nomor internasional", "International number")}</option>}
                {countryOptions.map(({ country, name }) => (
                  <option key={country} value={country}>{phoneCountryCode(country)} · {name}</option>
                ))}
              </select>
              <input
                id="profile-phone"
                type="tel"
                inputMode="tel"
                autoComplete={phone.country ? "tel-national" : "tel"}
                maxLength={PROFILE_FIELD_LIMITS.nomor_telpon}
                placeholder={phone.country === "ID" ? "812 3456 7890" : undefined}
                aria-describedby="profile-phone-help"
                value={phone.number}
                onChange={event => {
                  const number = event.target.value;
                  const international = number.trimStart().startsWith("+") ? parseProfilePhoneInput(number) : null;
                  setPhone(current => international?.country && international.number ? international : { ...current, number });
                }}
              />
              <FiEdit2 aria-hidden="true" />
            </div>
            <small id="profile-phone-help" className={styles.phoneHelp}>
              {phone.country === "ID" ? text(
                "Untuk Indonesia (+62), masukkan nomor mulai dari 8, misalnya 812 3456 7890.",
                "For Indonesia (+62), enter your number starting with 8, for example 812 3456 7890.",
              ) : phone.country ? text(
                "Masukkan nomor telepon tanpa kode negara.",
                "Enter your phone number without the country calling code.",
              ) : text(
                "Masukkan nomor telepon lengkap dengan kode negara.",
                "Enter the full phone number with its country calling code.",
              )}
            </small>
          </div>
          <fieldset className={styles.gender}>
            <legend>
              {text("Jenis Kelamin", "Gender")}{" "}
              {/* <small>{text("(opsional)", "(optional)")}</small> */}
            </legend>
            {[
              ["Laki-laki", text("Laki-laki", "Male")],
              ["Perempuan", text("Perempuan", "Female")],
              ["", text("Tidak ingin menyebutkan", "Prefer not to say")],
            ].map(([value, title]) => (
              <label key={title}>
                <input
                  type="radio"
                  name="gender"
                  value={value}
                  checked={(profile.jenis_kelamin || "") === value}
                  onChange={() =>
                    setProfile({ ...profile, jenis_kelamin: value })
                  }
                />
                {title}
              </label>
            ))}
          </fieldset>
          {(
            [
              [
                "alamat_domisili",
                text("Alamat Domisili", "Domicile"),
                text(
                  "Kota atau wilayah tempat tinggal Anda",
                  "Your city or area of residence",
                ),
              ],
              [
                "peran_saat_ini",
                text("Peran Saat Ini", "Current Role"),
                text(
                  "Tambahkan jabatan atau peran Anda",
                  "Add your current role",
                ),
              ],
              [
                "organisasi_perusahaan",
                text("Organisasi / Perusahaan", "Organization / Company"),
                text(
                  "Tambahkan organisasi atau perusahaan Anda",
                  "Add your organization or company",
                ),
              ],
            ] as const
          ).map(([key, title, placeholder]) => (
            <label key={key} htmlFor={`profile-${key}`}>
              {title}{" "}
              {/* {key === "alamat_domisili" ? (
                <span>*</span>
              ) : (
                <small>{text("(opsional)", "(optional)")}</small>
              )} */}
              <div className={styles.inputRow}>
                <input
                  id={`profile-${key}`}
                  value={profile[key] || ""}
                  placeholder={placeholder}
                  maxLength={PROFILE_FIELD_LIMITS[key]}
                  onChange={(event) =>
                    setProfile({ ...profile, [key]: event.target.value })
                  }
                />
                <FiEdit2 aria-hidden="true" />
              </div>
            </label>
          ))}
          <p className={styles.requiredNote}>
            {text(
              "*Harap lengkapi profil untuk melanjutkan ke proses booking",
              "*Please complete your profile to proceed with the booking process.",
            )}
          </p>
          <div className={styles.actions}>
            <button
             className={`${styles.primary} ${styles.saveButton}`}
              disabled={saving || profileError}
            >
              {saving
                ? text("Menyimpan…", "Saving…")
                : text("Simpan Perubahan", "Save Changes")}
            </button>
            {next && missing.length === 0 && (
              <Link className={styles.outline} href={next}>
                {text("Lanjutkan Booking", "Continue Booking")} <FiArrowRight />
              </Link>
            )}
          </div>
        </form>
        <details className={styles.emailSettings}>
          <summary>{text("Ubah alamat email", "Change email address")}</summary>
          <form onSubmit={changeEmail}>
            <label htmlFor="new-email">
              {text("Alamat email baru", "New email address")}
            </label>
            <input
              id="new-email"
              type="email"
              required
              maxLength={254}
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
            />
            <p>
              {text(
                "Konfirmasikan perubahan melalui tautan yang dikirim ke alamat email Anda.",
                "Confirm the change using the verification links sent to your inboxes.",
              )}
            </p>
            <button className={styles.outline} disabled={emailBusy}>
              {text("Kirim Email Verifikasi", "Send Verification Email")}
            </button>
          </form>
        </details>
        <div className={styles.helpLinks}>
          <Link href={`${prefix}/forgot-password`}>
            {text("Ubah kata sandi", "Change password")}
          </Link>
          <Link href={`${prefix}/account-policy`}>
            {text("Privasi akun", "Account privacy")}
          </Link>
        </div>
      </section>
      <section
        id="profile-panel-history"
        role="tabpanel"
        aria-labelledby="profile-tab-history"
        hidden={tab !== "history"}
        className={styles.history}
      >
        <div className={styles.historyIntro}>
          <h2>{text("Perjalanan Coaching Anda", "Your Coaching Journey")}</h2>
        </div>
        <div
          className={styles.filters}
          aria-label={text(
            "Filter status pada halaman ini",
            "Filter statuses on this page",
          )}
        >
          {[
            ["ALL", text("Semua", "All")],
            ["WAITING_SCHEDULE", "Waiting Schedule"],
            ["COMPLETED", "Completed"],
            ["CANCELLED", "Cancelled"],
          ].map(([value, title]) => (
            <button
              key={value}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {title}
            </button>
          ))}
        </div>
        {isLoading && (
          <p role="status">
            {text("Memuat riwayat booking…", "Loading your bookings…")}
          </p>
        )}
        {historyError && (
          <div className={styles.error} role="alert">
            <p>
              {text(
                "Riwayat booking belum dapat dimuat.",
                "Your bookings could not be loaded.",
              )}
            </p>
            <button className={styles.outline} onClick={() => mutate()}>
              {text("Coba Lagi", "Try Again")}
            </button>
          </div>
        )}
        {history?.bookings
          .filter(
            (booking) => filter === "ALL" || historyStatus(booking) === filter,
          )
          .map((booking) => {
            const session = booking.coaching_sessions[0];
            const paid = booking.payments.find((payment) =>
              paidStatuses.includes(payment.status),
            );
            const latestPayment = [...booking.payments].sort((a, b) =>
              b.created_at.localeCompare(a.created_at),
            )[0];
            const payment = paid || latestPayment;
            const status =
              session?.status || (paid ? "WAITING_SCHEDULE" : "UNPAID");
            const statusTitle =
              status === "WAITING_SCHEDULE"
                ? "Waiting Schedule"
                : status === "COMPLETED"
                  ? "Completed"
                  : status === "CANCELLED"
                    ? "Cancelled"
                    : text("Menunggu Pembayaran", "Awaiting Payment");
            const coachName =
              booking.profiles?.name ||
              text("Coach Samaloop", "Samaloop Coach");
            const paymentUrl = safePaymentUrl(payment?.payment_link || null);
            const contact = `https://wa.me/6285770916736?text=${encodeURIComponent(`Halo Admin Samaloop, saya ingin bertanya tentang booking ${booking.id} dengan coach ${coachName}.`)}`;
            const canComplete =
              status === "WAITING_SCHEDULE" &&
              session &&
              (!session.session_date ||
                Date.parse(session.session_date) <= Date.now());
            return (
              <article key={booking.id} className={styles.card}>
                <div className={styles.cardHeading}>
                  <h3>
                    {text("Sesi coaching dengan", "Coaching session with")}{" "}
                    <span>{coachName}</span>
                  </h3>
                  <span
                    className={`${styles.badge} ${status === "COMPLETED" ? styles.completed : status === "CANCELLED" ? styles.cancelled : styles.waiting}`}
                  >
                    {statusTitle}
                  </span>
                </div>
                <p className={styles.reference}>
                  {text("Referensi", "Reference")}: {booking.id}
                </p>
                <div className={styles.bookingDate}>
                  <FiCalendar />
                  <div>
                    <span>{text("Tanggal Booking", "Booking Date")}</span>
                    <strong>{date(booking.created_at, true)} WIB</strong>
                  </div>
                </div>
                {session?.session_date && (
                  <div className={styles.bookingDate}>
                    <FiClock />
                    <div>
                      <span>{text("Jadwal Sesi", "Session Schedule")}</span>
                      <strong>{date(session.session_date, true)} WIB</strong>
                    </div>
                  </div>
                )}
                {status === "WAITING_SCHEDULE" && (
                  <p className={styles.cardNote}>
                    {session?.session_date
                      ? text(
                          "Jadwal sudah dicatat. Hubungi admin untuk koordinasi atau perubahan.",
                          "Your schedule is recorded. Contact admin for coordination or changes.",
                        )
                      : text(
                          "Pembayaran berhasil. Silakan koordinasikan jadwal sesi dengan admin.",
                          "Payment received. Please coordinate your session schedule with admin.",
                        )}
                  </p>
                )}
                {payment && (
                  <p className={styles.payment}>
                    {text("Pembayaran", "Payment")}:{" "}
                    <strong>
                      {paid ? text("Lunas", "Paid") : payment.status}
                    </strong>{" "}
                    ·{" "}
                    {new Intl.NumberFormat(en ? "en-US" : "id-ID", {
                      style: "currency",
                      currency: "IDR",
                      maximumFractionDigits: 0,
                    }).format(Number(payment.amount))}
                  </p>
                )}
                {booking.payment_status === "PAYMENT_SETUP_FAILED" && !paid && (
                  <p className={styles.cardNote}>
                    {text(
                      "Tautan pembayaran belum tersedia. Hubungi admin dengan referensi booking ini.",
                      "A payment link is not available yet. Contact admin with this booking reference.",
                    )}
                  </p>
                )}
                {status === "CANCELLED" && (
                  <p className={styles.cardNote}>
                    {session?.cancellation_reason ||
                      text(
                        "Sesi dibatalkan oleh admin. Hubungi admin untuk informasi lebih lanjut.",
                        "This session was cancelled by admin. Contact admin for details.",
                      )}
                  </p>
                )}
                {!!session?.reviews?.length && (
                  <blockquote className={styles.savedReview}>
                    <FiStar /> {session.reviews[0].score}/5{" "}
                    <p>{session.reviews[0].description}</p>
                  </blockquote>
                )}
                <div className={styles.actions}>
                  {canComplete && !reviewing && (
                    <button
                      className={styles.primary}
                      onClick={() => setReviewing(session.id)}
                    >
                      {text("Selesai & Tulis Ulasan", "Done & Write Review")}
                    </button>
                  )}
                  {booking.profiles?.slug && (
                    <Link
                      className={styles.outline}
                      href={`${prefix}/coach/${encodeURIComponent(booking.profiles.slug)}?book=1`}
                    >
                      {text("Booking Lagi", "Book Again")}
                    </Link>
                  )}
                  {!paid && payment?.status === "PENDING" && paymentUrl && (
                    <a
                      href={paymentUrl}
                      className={styles.primary}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {text("Lanjutkan Pembayaran", "Continue Payment")}
                    </a>
                  )}
                  <a
                    href={contact}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.admin}
                  >
                    <FiMessageCircle />
                    {text("Hubungi Admin", "Contact Admin")}
                  </a>
                </div>
                {reviewing === session?.id && canComplete && (
                  <form
                    className={styles.reviewForm}
                    onSubmit={(event) => complete(event, session.id)}
                  >
                    <h4>
                      {text(
                        "Bagaimana pengalaman coaching Anda?",
                        "How was your coaching experience?",
                      )}
                    </h4>
                    <label>
                      {text("Penilaian", "Rating")}
                      <select name="score" required defaultValue="">
                        <option value="" disabled>
                          {text("Pilih nilai", "Choose a rating")}
                        </option>
                        {[5, 4, 3, 2, 1].map((value) => (
                          <option key={value} value={value}>
                            {value} / 5
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {text("Ulasan", "Review")}
                      <textarea
                        name="review"
                        required
                        minLength={10}
                        maxLength={2000}
                        rows={4}
                        placeholder={text(
                          "Ceritakan pengalaman Anda (10–2.000 karakter). Hindari informasi pribadi.",
                          "Share your experience (10–2,000 characters). Avoid personal information.",
                        )}
                      />
                    </label>
                    <label className={styles.confirm}>
                      <input type="checkbox" name="confirmed" required />
                      {text(
                        "Saya mengonfirmasi sesi coaching ini telah selesai. Ulasan saya akan ditampilkan secara anonim pada profil coach.",
                        "I confirm this session has finished. My review will appear anonymously on the coach’s profile.",
                      )}
                    </label>
                    <div className={styles.actions}>
                      <button className={styles.primary} disabled={saving}>
                        {saving
                          ? text("Menyimpan…", "Saving…")
                          : text(
                              "Kirim Ulasan & Selesaikan",
                              "Submit Review & Complete",
                            )}
                      </button>
                      <button
                        className={styles.outline}
                        type="button"
                        onClick={() => setReviewing(null)}
                        disabled={saving}
                      >
                        {text("Kembali", "Back")}
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        {history &&
          !history.bookings.filter(
            (booking) => filter === "ALL" || historyStatus(booking) === filter,
          ).length && (
            <div className={styles.empty}>
              <FiCalendar size={36} />
              <h3 style={{ marginTop: "1rem", marginBottom: "1rem" }}>
                {text("Belum ada booking di sini", "No bookings here yet")}
              </h3>
              <Link className={styles.outline} href={`${prefix}/search`}>
                {text("Temukan Coach", "Find a Coach")}
              </Link>
            </div>
          )}
        {history && (page > 0 || history.hasMore) && (
          <div className={styles.pagination}>
            <button
              className={styles.outline}
              disabled={page === 0}
              onClick={() => {
                setPage(page - 1);
                setFilter("ALL");
              }}
            >
              {text("Sebelumnya", "Previous")}
            </button>
            <span>
              {text("Halaman", "Page")} {page + 1}
            </span>
            <button
              className={styles.outline}
              disabled={!history.hasMore}
              onClick={() => {
                setPage(page + 1);
                setFilter("ALL");
              }}
            >
              {text("Berikutnya", "Next")}
            </button>
          </div>
        )}
        <p className={styles.historyFootnote}>
          {text(
            "Pembatalan sesi dikoordinasikan melalui WhatsApp. Admin akan memperbarui status setelah diskusi. Pembatalan tidak otomatis berarti pengembalian dana.",
            "Coordinate cancellations through WhatsApp. Admin updates the status after discussion. Cancellation does not automatically mean a refund.",
          )}
        </p>
      </section>
    </main>
  );
}
