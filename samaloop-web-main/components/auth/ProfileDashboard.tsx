"use client";
import PendingButton from "@/components/PendingButton";
import RetryButton from "@/components/RetryButton";
import { LoadingSpinner } from "@/components/PendingButton";
import usePendingAction from "@/hooks/usePendingAction";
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
import * as flags from "country-flag-icons/react/3x2";
import Select, { components as selectComponents, type InputProps } from "react-select";
import useSWR from "swr";
import {
  FiArrowRight,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiChevronDown,
  FiGlobe,
  FiMail,
  FiMessageCircle,
  FiUser,
} from "react-icons/fi";
import {
  PROFILE_FIELD_LIMITS,
  missingProfileFields,
  validProfilePhone,
  type PublicProfile,
} from "@/lib/booking/profile";
import { formatProfilePhoneInput, parseProfilePhoneInput, phoneCountries, phoneCountryCode, stripLeadingPhoneZeros, type ProfilePhoneInput } from "@/lib/booking/phone-input";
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
  reviews: { review_id: number; description: string }[];
};
type Booking = {
  id: string;
  created_at: string;
  payment_status: string;
  coupon_code: string | null;
  original_amount: number | null;
  discount_amount: number | null;
  final_amount: number | null;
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

function CountrySearchInput<Option>(props: InputProps<Option, false>) {
  const { menuIsOpen, placeholder } = props.selectProps;
  return <selectComponents.Input {...props} placeholder={menuIsOpen && typeof placeholder === "string" ? placeholder : undefined} />;
}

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
  const detectPhoneCountry = useRef(false);
  const [countryLabelsReady, setCountryLabelsReady] = useState(false);
  useEffect(() => setCountryLabelsReady(true), []);
  const countryOptions = useMemo(() => {
    const language = en ? "en" : "id";
    const names = countryLabelsReady ? new Intl.DisplayNames([language], { type: "region" }) : null;
    const option = (country: (typeof phoneCountries)[number]) => ({
      country,
      label: `${names?.of(country) ?? country} (${phoneCountryCode(country)})`,
    });
    const otherCountries = phoneCountries.filter(country => country !== "ID").map(option);
    if (names) otherCountries.sort((a, b) => a.label.localeCompare(b.label, language));
    return [option("ID"), ...otherCountries];
  }, [en, countryLabelsReady]);
  const internationalOption = { country: "" as const, label: text("Nomor internasional", "International number") };
  const changePhoneNumber = (value: string) => {
    if (value.trimStart().startsWith("+")) {
      const international = parseProfilePhoneInput(value, phone.country);
      detectPhoneCountry.current = Boolean(international.country);
      setPhone(international.country || validProfilePhone(international.number)
        ? international
        : { ...phone, number: value });
      return;
    }
    const number = phone.country ? stripLeadingPhoneZeros(value) : value;
    if (detectPhoneCountry.current && phone.country && number) {
      const detected = parseProfilePhoneInput(phoneCountryCode(phone.country) + number, phone.country);
      setPhone({ country: detected.country || phone.country, number });
      return;
    }
    setPhone({ ...phone, number });
  };
  const [savedProfile, setSavedProfile] = useState(initialProfile);
  const { pending, start, finish } = usePendingAction<"profile" | "review" | "email">();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState("ALL");
  const [reviewing, setReviewing] = useState<{ sessionId: string; confirmed: boolean } | null>(null);
  const reviewSessionId = reviewing?.sessionId;
  const reviewInputRef = useRef<HTMLTextAreaElement>(null);
  const [newEmail, setNewEmail] = useState("");
  const statusRef = useRef<HTMLParagraphElement>(null);
  const next = params.has("next")
    ? safeReturnPath(params.get("next"), `${prefix}/search`)
    : null;
  const missing = missingProfileFields(savedProfile);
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
  useEffect(() => {
    if (reviewSessionId) reviewInputRef.current?.focus();
  }, [reviewSessionId]);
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
    if (!start("profile")) return;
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
      finish();
    }
  };
  const complete = async (
    event: FormEvent<HTMLFormElement>,
    sessionId: string,
  ) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    if (values.get("confirmed") !== "on" || !start("review")) return;
    setError("");
    setMessage("");
    try {
      await request("/api/account/complete", "POST", {
        sessionId,
        review: values.get("review"),
        confirmed: true,
        anonymous: values.get("anonymous") === "on",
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
      finish();
    }
  };
  const changeEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!start("email")) return;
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
      finish();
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
        {profileError && (
          <p className={styles.error} role="alert">
            {text(
              "Profil belum dapat dimuat. Muat ulang halaman sebelum menyimpan perubahan.",
              "Your profile could not be loaded. Reload the page before saving changes.",
            )}
          </p>
        )}
        <div className={styles.profileLayout}>
          <section className={styles.form} aria-labelledby="profile-email-heading">
            <header className={styles.accountHeading}>
              <FiMail aria-hidden="true" />
              <h2 id="profile-email-heading">{text("Email akun", "Account email")}</h2>
            </header>
            <p className={styles.accountEmail}>{email || text("Belum tersedia", "Unavailable")}</p>
            {email && (
              <p className={styles.emailVerified}>
                <FiCheckCircle aria-hidden="true" />
                {text("Terverifikasi", "Verified")}
              </p>
            )}
            <details className={styles.changeEmail}>
              <summary>
                {text("Ubah alamat email", "Change email address")}
                <FiChevronDown aria-hidden="true" />
              </summary>
              <form onSubmit={changeEmail} className={styles.emailForm}>
                <div className={styles.field}>
                  <label htmlFor="new-email">{text("Alamat email baru", "New email address")}</label>
                  <input
                    id="new-email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={newEmail}
                    onChange={(event) => setNewEmail(event.target.value)}
                  />
                </div>
                <PendingButton type="submit" className={styles.outline} disabled={pending !== null} pending={pending === "email"} pendingLabel={text("Mengirim…", "Sending…")}>
                  {text("Kirim verifikasi", "Send verification")}
                </PendingButton>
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
          <form onSubmit={save} className={styles.form} aria-labelledby="profile-form-heading">
            <header className={styles.profileIntro}>
              <span className={styles.avatar}><FiUser size={24} aria-hidden="true" /></span>
              <div>
                <h2 id="profile-form-heading">{text("Data profil", "Profile details")}</h2>
              </div>
            </header>
            <div className={styles.profileFields}>
              <div className={styles.field}>
                <label htmlFor="profile-name">
                  {text("Nama lengkap", "Full name")} <span aria-hidden="true">*</span>
                </label>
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
              </div>
              <div className={styles.field}>
                <label htmlFor="profile-phone">
                  {text("Nomor Telepon / WhatsApp", "Phone / WhatsApp Number")}{" "}
                  <span aria-hidden="true">*</span>
                </label>
                <div className={styles.phoneRow}>
                  <Select
                    className={styles.phoneCountry}
                    instanceId="profile-phone-country"
                    aria-label={text("Kode negara", "Country calling code")}
                    placeholder={text("Cari negara atau kode", "Search country or code")}
                    menuPlacement="bottom"
                    openMenuOnFocus
                    options={phone.country ? countryOptions : [internationalOption, ...countryOptions]}
                    value={countryOptions.find(option => option.country === phone.country) ?? internationalOption}
                    getOptionValue={option => option.country}
                    formatOptionLabel={({ country, label }) => {
                      const Flag = country ? flags[country] : FiGlobe;
                      return (
                        <span className={styles.phoneFlag} title={label}>
                          <Flag aria-hidden="true" />
                          {country && phoneCountryCode(country)}
                        </span>
                      );
                    }}
                    onChange={option => {
                      if (!option) return;
                      detectPhoneCountry.current = false;
                      setPhone(current => ({
                        country: option.country,
                        number: current.country ? stripLeadingPhoneZeros(current.number) : "",
                      }));
                    }}
                    components={{ IndicatorSeparator: null, Input: CountrySearchInput }}
                    noOptionsMessage={() => text("Tidak ditemukan", "No matches")}
                    styles={{
                      control: (base, { isFocused }) => ({
                        ...base,
                        minHeight: 44,
                        backgroundColor: "#fff",
                        borderColor: isFocused ? "#a75218" : "#d2c9c1",
                        borderRadius: 8,
                        boxShadow: isFocused ? "0 0 0 1px #a75218" : "none",
                        "&:hover": { borderColor: "#a75218" },
                      }),
                      valueContainer: base => ({ ...base, position: "static", overflow: "visible", padding: "0 0 0 9px" }),
                      dropdownIndicator: base => ({ ...base, padding: 5 }),
                      input: (base, { selectProps }) => selectProps.menuIsOpen ? {
                        ...base,
                        position: "absolute",
                        top: "calc(100% + 15px)",
                        left: 9,
                        zIndex: 6,
                        margin: 0,
                        width: "calc(var(--phone-country-menu-width) - 20px)",
                        display: "block",
                        padding: "7px 9px",
                        border: "1px solid #c8bfb7",
                        borderRadius: 6,
                        backgroundColor: "#fff",
                        "&:after": { display: "none" },
                      } : base,
                      menu: base => ({ ...base, width: "var(--phone-country-menu-width)", paddingTop: 44, zIndex: 5 }),
                      option: base => ({ ...base, padding: "8px 16px" }),
                    }}
                  />
                  <input
                    id="profile-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete={phone.country ? "tel-national" : "tel"}
                    maxLength={PROFILE_FIELD_LIMITS.nomor_telpon}
                    placeholder={text("Mis. +62…", "E.g. +62…")}
                    value={phone.number}
                    onChange={event => changePhoneNumber(event.target.value)}
                  />
                </div>
              </div>
              {(
                [
                  ["alamat_domisili", text("Domisili", "Location"), text("Kota atau wilayah", "City or area")],
                  ["peran_saat_ini", text("Peran saat ini", "Current role"), text("Jabatan atau peran", "Job title or role")],
                  ["organisasi_perusahaan", text("Organisasi / perusahaan", "Organization / company"), ""],
                ] as const
              ).map(([key, title, placeholder]) => (
                <div key={key} className={key === "alamat_domisili" ? `${styles.field} ${styles.fullField}` : styles.field}>
                  <label htmlFor={`profile-${key}`}>
                    {title}
                    {key === "alamat_domisili" && <span aria-hidden="true"> *</span>}
                  </label>
                  <input
                    id={`profile-${key}`}
                    value={profile[key] || ""}
                    placeholder={placeholder || undefined}
                    maxLength={PROFILE_FIELD_LIMITS[key]}
                    onChange={(event) =>
                      setProfile({ ...profile, [key]: event.target.value })
                    }
                  />
                </div>
              ))}
              <fieldset className={`${styles.gender} ${styles.fullField}`}>
                <legend>{text("Jenis kelamin", "Gender")}</legend>
                <div className={styles.genderOptions}>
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
                        onChange={() => setProfile({ ...profile, jenis_kelamin: value })}
                      />
                      {title}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            <footer className={styles.profileFooter}>
              <p>{text("* Wajib untuk melanjutkan booking.", "* Required to continue booking.")}</p>
              <div className={styles.actions}>
                <PendingButton type="submit" className={styles.primary} disabled={pending !== null || profileError} pending={pending === "profile"} pendingLabel={text("Menyimpan…", "Saving…")}>
                  {text("Simpan perubahan", "Save changes")}
                </PendingButton>
                {next && missing.length === 0 && (
                  <Link className={styles.outline} href={next}>
                    {text("Lanjutkan booking", "Continue booking")} <FiArrowRight aria-hidden="true" />
                  </Link>
                )}
              </div>
            </footer>
          </form>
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
            ["WAITING_SCHEDULE", text("Sesi Aktif", "Active Sessions")],
            ["COMPLETED", text("Selesai", "Completed")],
            ["CANCELLED", text("Dibatalkan", "Cancelled")],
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
            <LoadingSpinner /> {text("Memuat riwayat booking…", "Loading your bookings…")}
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
            <RetryButton className={styles.outline} retry={mutate} en={en} />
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
            const currency = new Intl.NumberFormat(en ? "en-US" : "id-ID", {
              style: "currency",
              currency: "IDR",
              maximumFractionDigits: 2,
              minimumFractionDigits: 0,
            });
            const status =
              session?.status || (paid ? "WAITING_SCHEDULE" : "UNPAID");
            const statusTitle =
              status === "WAITING_SCHEDULE"
                ? session?.session_date
                  ? text("Terjadwal", "Scheduled")
                  : text("Menunggu Jadwal", "Awaiting Schedule")
                : status === "COMPLETED"
                  ? text("Selesai", "Completed")
                  : status === "CANCELLED"
                    ? text("Dibatalkan", "Cancelled")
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
            const isReviewOpen = canComplete && reviewing?.sessionId === session.id;
            const reviewId = `review-${booking.id}`;
            return (
              <article key={booking.id} className={`${styles.card} ${styles.bookingCard}`}>
                <div className={styles.cardHeading}>
                  <div>
                    <h3>Coach {coachName}</h3>
                  </div>
                  {/* <span
                    className={`${styles.badge} ${status === "COMPLETED" ? styles.completed : status === "CANCELLED" ? styles.cancelled : styles.waiting}`}
                  >
                    {statusTitle}
                  </span> */}
                </div>
                <dl className={styles.bookingDetails}>
                  <div>
                    <dt><FiCalendar aria-hidden="true" />{text("Tanggal booking", "Booking date")}</dt>
                    <dd>{date(booking.created_at, true)} WIB</dd>
                  </div>
                  {session?.session_date && (
                    <div>
                      <dt><FiClock aria-hidden="true" />{text("Jadwal sesi", "Session schedule")}</dt>
                      <dd>{date(session.session_date, true)} WIB</dd>
                    </div>
                  )}
                  {payment && (
                    <div>
                      <dt>{text("Pembayaran", "Payment")}</dt>
                      <dd>
                        {paid ? (booking.final_amount === 0 ? text("Kupon gratis", "Free with coupon") : text("Lunas", "Paid")) : payment.status === "PENDING" ? text("Menunggu pembayaran", "Awaiting payment") : payment.status}
                        {" · "}
                        {currency.format(Number(payment.amount))}
                      </dd>
                    </div>
                  )}
                  {booking.coupon_code && (
                    <div>
                      <dt>{text("Kupon", "Coupon")} {booking.coupon_code}</dt>
                      <dd>
                        {currency.format(Number(booking.original_amount))}
                        {" − "}
                        {currency.format(Number(booking.discount_amount))}
                        {" = "}
                        {currency.format(Number(booking.final_amount))}
                      </dd>
                    </div>
                  )}
                </dl>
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
                    <p>{session.reviews[0].description}</p>
                  </blockquote>
                )}
                {!isReviewOpen && (
                  <div className={styles.actions}>
                    {canComplete && !reviewing && (
                      <button
                        className={styles.primary}
                        onClick={() => setReviewing({ sessionId: session.id, confirmed: false })}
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
                  </div>
                )}
                {isReviewOpen && (
                  <form
                    className={styles.reviewForm}
                    onSubmit={(event) => complete(event, session.id)}
                  >
                    <div className={styles.reviewFields}>
                      <div className={styles.reviewInput}>
                        <label htmlFor={reviewId}>{text("Tulis Ulasan", "Write a Review")}</label>
                        <textarea
                          id={reviewId}
                          ref={reviewInputRef}
                          name="review"
                          required
                          minLength={10}
                          maxLength={2000}
                          rows={4}
                          placeholder={text(
                            "Bagaimana pengalaman coaching Anda?",
                            "How was your coaching experience?",
                          )}
                        />
                        <div className={styles.reviewPrivacy}>
                          <label className={styles.anonymousOption}>
                            <input type="checkbox" name="anonymous" aria-describedby={`${reviewId}-privacy`} />
                            {text("Tampilkan sebagai anonim (opsional)", "Post anonymously (optional)")}
                          </label>
                        </div>
                      </div>
                      <div className={styles.reviewOptions}>
                        <label className={styles.confirm}>
                          <input
                            type="checkbox"
                            name="confirmed"
                            required
                            checked={reviewing.confirmed}
                            onChange={(event) => setReviewing({ sessionId: session.id, confirmed: event.target.checked })}
                          />
                          {text("Konfirmasi sesi telah selesai", "Confirm the session is complete")}
                        </label>
                      </div>
                    </div>
                    <div className={`${styles.actions} ${styles.reviewActions}`}>
                      <button
                        className={styles.outline}
                        type="button"
                        onClick={() => setReviewing(null)}
                        disabled={pending === "review"}
                      >
                        {text("Batal", "Cancel")}
                      </button>
                      <PendingButton type="submit" className={styles.primary} disabled={pending !== null || !reviewing.confirmed} pending={pending === "review"} pendingLabel={text("Mengirim ulasan…", "Sending review…")}>
                        {text("Kirim Ulasan", "Submit Review")}
                      </PendingButton>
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
