"use client";

import PendingButton from "@/components/PendingButton";
import usePendingAction from "@/hooks/usePendingAction";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FiArrowLeft, FiCheckCircle, FiEye, FiEyeOff, FiLock, FiMail } from "react-icons/fi";
import { useLocale } from "@/context/LocaleContext";
import { PASSWORD_MIN_LENGTH, safeReturnPath } from "@/lib/auth/config";
import Turnstile from "./Turnstile";
import styles from "./Auth.module.css";

export type AuthMode = "login" | "coach-login" | "register" | "register-coach" | "forgot-password" | "reset-password";
export default function AuthForm({ mode }: { mode: AuthMode }) {
  const { locale } = useLocale();
  const en = locale === "en";
  const text = (id: string, english: string) => en ? english : id;
  const prefix = en ? "/en" : "";
  const router = useRouter();
  const params = useSearchParams();
  const next = safeReturnPath(params.get("next"), `${prefix}/search`);
  const { pending, start, finish } = usePendingAction<"submit" | "resend-code" | "resend-email">();
  const [redirecting, startRedirect] = useTransition();
  const busy = pending !== null || redirecting;
  const [error, setError] = useState("");
  useEffect(() => { if (error) document.getElementById("auth-error")?.focus(); }, [error]);
  const [success, setSuccess] = useState(false);
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [resent, setResent] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const registration = mode === "register";
  const resetting = mode === "reset-password";
  const recovery = mode === "forgot-password";
  const coachLogin = mode === "coach-login";
  const coachRegistration = mode === "register-coach";
  const login = mode === "login" || coachLogin;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const captchaRequired = Boolean(siteKey) && !resetting;
  const waitingForCaptcha = captchaRequired && !captchaToken;
  const captcha = siteKey && captchaRequired &&
    <Turnstile key={captchaAttempt} siteKey={siteKey} en={en} onToken={setCaptchaToken} />;
  const createsPassword = registration || resetting || coachRegistration;
  const [codeRequested, setCodeRequested] = useState(false);
  const passwordField = (login || createsPassword) && (!coachRegistration || codeRequested);
  const passwordHint = text(`Minimal ${PASSWORD_MIN_LENGTH} karakter.`, `At least ${PASSWORD_MIN_LENGTH} characters.`);
  const headings: Record<AuthMode, string> = {
    login: text("Selamat Datang Kembali", "Welcome Back"),
    "coach-login": text("Masuk sebagai Coach", "Login as a Coach"),
    "register-coach": text("Daftar Akun Coach", "Register Coach Account"),
    register: text("Mulai Perjalanan Anda", "Start Your Journey"),
    "forgot-password": text("Lupa Kata Sandi?", "Forgot Your Password?"),
    "reset-password": text("Buat Kata Sandi Baru", "Choose a New Password"),
  };
  const subtitles: Record<AuthMode, string> = {
    login: text("Masuk untuk menemukan coach yang sesuai dan menjadwalkan sesi Anda.", "Sign in to find the right coach and schedule your next session."),
    "coach-login": text("Kelola profil, riwayat sesi, dan ulasan Anda di Samaloop.", "Manage your profile, session history, and reviews on Samaloop."),
    "register-coach": text("Gunakan email yang tercatat di profil coach Samaloop Anda.", "Use the email address listed on your Samaloop coach profile."),
    register: text("Buat akun Samaloop untuk terhubung dengan coach dan mengembangkan potensi Anda.", "Join Samaloop to connect with professional coaches and take your next step forward."),
    "forgot-password": text("Masukkan email akun Anda. Kami akan mengirimkan tautan untuk mengatur ulang kata sandi.", "Enter your account email and we’ll send you a password reset link."),
    "reset-password": text("Masukkan dan konfirmasi kata sandi baru Anda.", "Enter and confirm your new password."),
  };
  const errorMessage = (code: string) => {
    switch (code) {
      case "captcha_failed": return text("Verifikasi keamanan gagal. Selesaikan verifikasi baru dan coba lagi.", "Security verification failed. Complete a new verification and try again.");
      case "invalid_coach_login": return text("Email ini belum terhubung ke profil coach. Hubungi admin Samaloop untuk mendapatkan link registrasi.", "This email isn’t linked to a coach profile yet. Ask Samaloop support for the registration link.");
      case "invalid_email": return text("Masukkan alamat email yang valid.", "Enter a valid email address.");
      case "coach_otp_setup_required": return text("Kode verifikasi belum tersedia. Hubungi admin Samaloop.", "Verification codes are currently unavailable. Contact Samaloop support.");
      case "invalid_coach_code": return text("Kode salah, kedaluwarsa, atau sudah terpakai. Periksa kodenya atau minta kode baru.", "The code is incorrect, expired, or already used. Check it or request a new one.");
      case "invalid_coach_password": return text(`Untuk akun baru, gunakan minimal ${PASSWORD_MIN_LENGTH} karakter dan maksimal 72 byte.`, `For a new account, use at least ${PASSWORD_MIN_LENGTH} characters and no more than 72 bytes.`);
      case "invalid_password": return text(`Gunakan minimal ${PASSWORD_MIN_LENGTH} karakter dan pastikan konfirmasinya sama.`, `Use at least ${PASSWORD_MIN_LENGTH} characters and make sure the passwords match.`);
      case "coach_registration_unavailable": return text("Akun coach belum bisa diaktifkan. Silakan coba lagi atau hubungi admin Samaloop.", "Could not activate your coach account. Try again or contact Samaloop support.");
      case "coach_existing_login": return text("Kata sandi akun Samaloop yang terdaftar untuk email ini tidak cocok atau belum diatur. Gunakan kata sandi akun tersebut atau pilih Lupa kata sandi.", "The Samaloop account for this email has a different password or no password yet. Enter its existing password or select Forgot password.");
      case "coach_existing_unconfirmed": return text("Konfirmasikan email akun Samaloop Anda sebelum mengaktifkan akun coach.", "Confirm your Samaloop account email before activating your coach account.");
      case "invalid_coach_registration": return text("Periksa email, kode, dan konfirmasi kata sandi Anda.", "Check your email, verification code, and password confirmation.");
      case "invalid_login": return text("Email atau kata sandi tidak sesuai. Silakan coba lagi.", "The email or password is incorrect. Please try again.");
      case "email_not_confirmed": return text("Konfirmasikan email Anda sebelum masuk. Anda dapat meminta email konfirmasi baru di bawah.", "Please confirm your email before signing in. You can request a new confirmation email below.");
      case "rate_limit": return text("Terlalu banyak permintaan. Tunggu beberapa saat lalu coba lagi.", "Too many requests. Please wait a little before trying again.");
      case "confirmation_configuration": return text("Pendaftaran sementara belum tersedia. Silakan hubungi admin Samaloop.", "Registration is temporarily unavailable. Please contact Samaloop support.");
      case "session_expired": return text("Sesi Anda berakhir. Minta tautan pengaturan ulang yang baru.", "Your session has expired. Please request a new reset link.");
      case "invalid_registration": return text("Periksa data Anda dan pastikan semua persetujuan telah diisi.", "Please check your details and complete the required acknowledgments.");
      default: return text("Permintaan belum dapat diproses. Periksa data Anda atau coba lagi nanti.", "We couldn’t complete your request. Check your details or try again later.");
    }
  };
  const request = async (action: string, body: object) => {
    if (waitingForCaptcha) throw new Error(errorMessage("captcha_failed"));
    try {
      const response = await fetch(`/api/auth/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, locale, next, captchaToken }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.error === "email_not_confirmed") setNeedsConfirmation(true);
        throw new Error(errorMessage(result.error));
      }
      return result;
    } finally {
      if (captchaRequired) {
        setCaptchaToken("");
        setCaptchaAttempt(attempt => attempt + 1);
      }
    }
  };
  const sendCoachCode = async (address: string) => {
    if (codeRequested && Date.now() < cooldown) {
      setError(text("Tunggu satu menit sebelum meminta kode baru.", "Wait one minute before requesting another code."));
      return;
    }
    if (!start(codeRequested ? "resend-code" : "submit")) return;
    setError("");
    try {
      await request("register-coach", { action: "send-code", email: address });
      setEmail(address.trim().toLowerCase());
      setCodeRequested(true);
      setCooldown(Date.now() + 60_000);
    } catch (err) { setError(err instanceof Error ? err.message : errorMessage("unknown")); }
    finally { finish(); }
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const address = String(form.get("email") || email);
    if (coachRegistration && !codeRequested) {
      await sendCoachCode(address);
      return;
    }
    const password = String(form.get("password") || "");
    const confirmation = String(form.get("confirmPassword") || "");
    if (createsPassword && password !== confirmation) {
      setError(text("Konfirmasi kata sandi tidak cocok.", "Your passwords do not match.")); return;
    }
    if (!start("submit")) return;
    setError("");
    try {
      const payload = coachRegistration
        ? { action: "register", email: address, code: String(form.get("code") || "").trim(), password, confirmPassword: confirmation }
        : { email: address, password, confirmPassword: confirmation, fullName: form.get("fullName"), acceptTerms: form.get("terms") === "on", acknowledgePrivacy: form.get("privacy") === "on", adultConfirmed: form.get("adult") === "on" };
      const result = await request(mode, payload);
      if (login) {
        window.dispatchEvent(new Event("samaloop-auth-change"));
        startRedirect(() => { router.replace(result.next); router.refresh(); });
      }
      else { setSuccess(true); if (resetting) { window.dispatchEvent(new Event("samaloop-auth-change")); router.refresh(); } }
    } catch (err) { setError(err instanceof Error ? err.message : errorMessage("unknown")); }
    finally { finish(); }
  };
  const resend = async () => {
    if (Date.now() < cooldown) { setError(text("Tunggu satu menit sebelum meminta email baru.", "Please wait one minute before requesting another email.")); return; }
    if (!email) { setError(text("Masukkan alamat email Anda terlebih dahulu.", "Please enter your email address first.")); return; }
    if (busy || !start("resend-email")) return;
    setError("");
    try { await request("resend", { email }); setCooldown(Date.now() + 60000); setResent(true); }
    catch (err) { setError(err instanceof Error ? err.message : errorMessage("unknown")); }
    finally { finish(); }
  };
  const link = (path: string) => `${prefix}/${path}?next=${encodeURIComponent(next)}`;
  const localeLink = `${en ? "" : "/en"}/${mode}?next=${encodeURIComponent(next)}`;

  return <main className={styles.shell}>
    <aside className={styles.brand} aria-label="Samaloop"><Image src="/images/auth/samaloop-banner.png" alt="Samaloop — Coaching & Learning Platform" fill priority sizes="(max-width: 767px) 100vw, 44vw" /></aside>
    <section className={styles.content}>
      <div className={styles.topline}><Link href={`${prefix}/search`}><FiArrowLeft aria-hidden="true" />{text("Cari Coach", "Find a Coach")}</Link><Link href={localeLink} hrefLang={en ? "id" : "en"}>{en ? "Bahasa Indonesia" : "English"}</Link></div>
      <div className={styles.formWrap}>
        {success ? <div className={styles.success}>
          {resetting ? <FiCheckCircle size={44} aria-hidden="true" /> : <FiMail size={44} aria-hidden="true" />}
          <h1>{coachRegistration ? text("Akun Coach Siap", "Coach Account Ready") : resetting ? text("Kata Sandi Diperbarui", "Password Updated") : text("Periksa Email Anda", "Check Your Email")}</h1>
          <p>{coachRegistration ? text("Masuk dengan email dan kata sandi Anda.", "Sign in with your email and password.") : resetting ? text("Silakan masuk kembali dengan kata sandi baru Anda.", "Please sign in again with your new password.") : recovery ? text("Jika email tersebut terdaftar, Anda akan menerima tautan untuk mengatur ulang kata sandi. Periksa juga folder spam.", "If an account exists for that email, you’ll receive a password reset link. Please check your spam folder too.") : text("Jika pendaftaran dapat diproses, email konfirmasi akan dikirim ke alamat Anda. Buka tautan di email untuk mengaktifkan akun. Periksa juga folder spam.", "If registration can be completed, a confirmation email will arrive shortly. Open the link to activate your account. Please check your spam folder too.")}</p>
          {registration && captcha}
          {registration && <PendingButton className={styles.secondary} disabled={busy || waitingForCaptcha} onClick={resend} pending={pending === "resend-email"} pendingLabel={text("Mengirim email…", "Sending email…")}>{text("Kirim Ulang Email Konfirmasi", "Resend Confirmation Email")}</PendingButton>}
          <Link className={styles.primaryLink} href={link(coachRegistration ? "coach-login" : "login")}>{text("Kembali ke Halaman Masuk", "Return to Sign In")}</Link>
        </div> : <>
          <header className={styles.heading}><h1>{headings[mode]}</h1><p>{subtitles[mode]}</p></header>
          {params.get("notice") === "link_expired" && <p className={styles.notice} role="status">{text("Tautan tidak valid atau telah kedaluwarsa. Minta email konfirmasi baru atau atur ulang kata sandi Anda.", "This link is invalid or has expired. Request a new confirmation email or reset your password.")}</p>}
          <form method="post" onSubmit={submit} className={styles.form}>
            {registration && <label htmlFor="fullName">{text("Nama lengkap", "Full name")}<input id="fullName" name="fullName" autoComplete="name" required minLength={2} maxLength={150} placeholder={text("Nama lengkap Anda", "Your full name")} /></label>}
            {!resetting && <label htmlFor="email">{text("Alamat email", "Email address")}<input id="email" name="email" type="email" autoComplete="email" required maxLength={254} readOnly={coachRegistration && codeRequested} value={email} onChange={event => setEmail(event.target.value)} placeholder="nama@email.com" /></label>}
            {coachRegistration && codeRequested && <>
              <p className={styles.notice} role="status">{text("Jika email memenuhi syarat, kode enam digit akan dikirim. Periksa juga folder spam. Kode berlaku 10 menit.", "If the email is eligible, a six-digit code will arrive shortly. Check your spam folder too. The code expires in 10 minutes.")}</p>
              <label htmlFor="coach-code">{text("Kode verifikasi", "Verification code")}<input id="coach-code" name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} /></label>
              <div className={styles.forgot}>
                <button className={styles.secondary} type="button" disabled={busy} onClick={() => { setCodeRequested(false); setError(""); }}>{text("Ubah email", "Change email")}</button>
                <PendingButton className={styles.secondary} disabled={busy || waitingForCaptcha} onClick={() => void sendCoachCode(email)} pending={pending === "resend-code"} pendingLabel={text("Mengirim kode…", "Sending code…")}>{text("Kirim ulang kode", "Resend code")}</PendingButton>
              </div>
            </>}
            {passwordField && <label htmlFor="password">{text("Kata sandi", "Password")}<div className={styles.password}><input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete={login ? "current-password" : "new-password"} required minLength={login || coachRegistration ? undefined : PASSWORD_MIN_LENGTH} maxLength={128} aria-describedby={login ? undefined : "password-hint"} /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? text("Sembunyikan kata sandi", "Hide password") : text("Tampilkan kata sandi", "Show password")} aria-pressed={showPassword}>{showPassword ? <FiEyeOff /> : <FiEye />}</button></div></label>}
            {createsPassword && passwordField && <>
              <p id="password-hint" className={styles.hint}>
                {coachRegistration ? text(
                  `Akun baru: minimal ${PASSWORD_MIN_LENGTH} karakter. Jika sudah punya akun Samaloop, gunakan kata sandi akun tersebut.`,
                  `New accounts: at least ${PASSWORD_MIN_LENGTH} characters. If you already have a Samaloop account, use its existing password.`,
                ) : passwordHint}
              </p>
              <label htmlFor="confirmPassword">
                {text("Konfirmasi kata sandi", "Confirm password")}
                <input id="confirmPassword" name="confirmPassword" type={showPassword ? "text" : "password"} autoComplete="new-password" required minLength={coachRegistration ? undefined : PASSWORD_MIN_LENGTH} maxLength={128} />
              </label>
            </>}
            {(login || coachRegistration) && <div className={styles.forgot}><Link href={`${prefix}/forgot-password`}>{text("Lupa kata sandi?", "Forgot password?")}</Link></div>}
            {registration && <div className={styles.agreements}>
              <label><input type="checkbox" name="terms" required /><span>{text("Saya menyetujui", "I agree to the")} <Link href={`${prefix}/terms-conditions`} target="_blank" rel="noopener noreferrer">{text("Syarat & Ketentuan", "Terms & Conditions")}</Link>.</span></label>
              <label><input type="checkbox" name="privacy" required /><span>{text("Saya telah membaca", "I have read the")} <Link href={`${prefix}/privacy-policy`} target="_blank" rel="noopener noreferrer">{text("Kebijakan Privasi", "Privacy Notice")}</Link> {text("dan pemberitahuan", "and the")} <Link href={`${prefix}/account-policy`} target="_blank" rel="noopener noreferrer">{text("Privasi Akun", "Account Privacy Notice")}</Link>.</span></label>
              <label><input type="checkbox" name="adult" required /><span>{text("Saya berusia 18 tahun atau lebih.", "I am at least 18 years old.")}</span></label>
            </div>}
            {captcha}
            {error && <p id="auth-error" tabIndex={-1} className={styles.error} role="alert">{error}</p>}
            <PendingButton className={styles.primary} disabled={busy || waitingForCaptcha} type="submit" pending={pending === "submit" || redirecting} pendingLabel={login ? text("Sedang masuk…", "Signing in…") : text("Memproses…", "Please wait…")}>{coachRegistration ? (codeRequested ? text("Aktifkan Akun Coach", "Activate Coach Account") : text("Kirim Kode Verifikasi", "Send Verification Code")) : registration ? text("Buat Akun", "Create Account") : recovery ? text("Kirim Tautan Pengaturan Ulang", "Send Reset Link") : resetting ? text("Simpan Kata Sandi Baru", "Save New Password") : text("Masuk", "Sign In")}</PendingButton>
          </form>
          {(login && (needsConfirmation || params.get("notice") === "link_expired")) && <PendingButton className={styles.secondary} disabled={busy || waitingForCaptcha} onClick={resend} pending={pending === "resend-email"} pendingLabel={text("Mengirim email…", "Sending email…")}>{text("Kirim Ulang Email Konfirmasi", "Resend Confirmation Email")}</PendingButton>}
          {mode === "login" && <Link className={styles.outlineLink} href={link("coach-login")}>Login as a coach</Link>}
          {!coachLogin && !coachRegistration && <p className={styles.switch}>{login ? text("Belum memiliki akun?", "New to Samaloop?") : registration ? text("Sudah memiliki akun?", "Already have an account?") : ""} <Link href={link(login ? "register" : "login")}>{login ? text("Daftar sekarang", "Create an account") : text("Masuk", "Sign in")}</Link></p>}
          {(coachLogin || coachRegistration) && <p className={styles.switch}><Link href={link(coachLogin ? "login" : "coach-login")}>{coachLogin ? text("Kembali ke login pengguna", "Back to member sign in") : text("Sudah punya akun coach? Masuk", "Already have a coach account? Sign in")}</Link></p>}
          {resetting && <Link className={styles.recoveryLink} href={`${prefix}/forgot-password`}>{text("Minta tautan pengaturan ulang baru", "Request a new reset link")}</Link>}
          <p className={styles.security}><FiLock aria-hidden="true" />{text("Gunakan kata sandi unik dan keluar pada perangkat bersama.", "Use a unique password and sign out on shared devices.")}</p>
        </>}
        {success && error && <p id="auth-error" tabIndex={-1} className={styles.error} role="alert">{error}</p>}
        {resent && <p className={styles.notice} role="status">{text("Jika akun memerlukan konfirmasi, email baru akan dikirim. Periksa kotak masuk dan folder spam Anda.", "If the account needs confirmation, a new email will be sent. Check your inbox and spam folder.")}</p>}
      </div>
    </section>
  </main>;
}
