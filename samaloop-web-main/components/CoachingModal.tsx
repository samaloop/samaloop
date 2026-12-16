"use client";
import PendingButton, { LoadingSpinner } from "@/components/PendingButton";
import usePendingAction from "@/hooks/usePendingAction";
import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { IoCheckmarkCircle, IoCardOutline } from "react-icons/io5"; // Tambah icon kartu
import { t } from "@/helper/helper";
import useSWR from "swr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type PublicProfile } from "@/lib/booking/profile";

type CouponQuote = {
  originalAmount: number;
  discountAmount: number;
  finalAmount: number;
};

const CoachingModal = ({ coach, isOpen, onClose, locale }: any) => {
  const { pending, start, finish } = usePendingAction<"booking" | "coupon">();
  const loading = pending === "booking";
  const checkingCoupon = pending === "coupon";
  const [isSuccess, setIsSuccess] = useState(false);
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null); // State untuk simpan link Xendit

  const [registrationId, setRegistrationId] = useState<string | null>(null);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [complimentary, setComplimentary] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [couponQuote, setCouponQuote] = useState<(CouponQuote & { requestId: string; coachId: string }) | null>(null);
  const [couponError, setCouponError] = useState("");
  const bookingRequests = useRef(new Map<string, string>());
  const paymentWindowRef = useRef<Window | null>(null);
  const router = useRouter();
  const prefix = locale === "en" ? "/en" : "";
  const modalRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [profileValidated, setProfileValidated] = useState(false);
  useEffect(() => { if (!isOpen) setProfileValidated(false); }, [isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    modalRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { closeRef.current(); return; }
      if (event.key !== "Tab") return;
      const elements = Array.from(modalRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]') || []);
      const first = elements[0]; const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", keydown);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener("keydown", keydown); previous?.focus(); };
  }, [isOpen]);
  const [submitError, setSubmitError] = useState("");
  const { data: account, error: profileError, isLoading: profileLoading } = useSWR<{ profile: PublicProfile; email: string; missing: string[] }>(isOpen ? "/api/account/profile" : null, async (url: string) => {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(response.status === 401 ? "AUTH_REQUIRED" : "PROFILE_UNAVAILABLE");
    return response.json();
  }, { revalidateOnMount: true, dedupingInterval: 0, onSuccess: () => setProfileValidated(true) });
  const [returnPath, setReturnPath] = useState("");
  useEffect(() => {
    if (!isOpen) return;
    const url = new URL(window.location.href); url.searchParams.set("book", "1");
    setReturnPath(url.pathname + url.search);
  }, [isOpen]);

  // Tambahkan state ini di dalam komponen CoachingModal
  const [paymentStep, setPaymentStep] = useState<"FORM" | "CHOOSE" | "XENDIT_PENDING">("FORM");
  useEffect(() => {
    if (isOpen || !paymentConfirmed) return;
    setPaymentConfirmed(false);
    setComplimentary(false);
    setPaymentStep("FORM");
    setIsSuccess(false);
    setRegistrationId(null);
    setPaymentUrl(null);
    setCouponCode("");
    setCouponQuote(null);
    setCouponError("");
  }, [isOpen, paymentConfirmed]);

  //fee parsing
  const rawFee = coach?.consultation_fee;
  const parsedFee = typeof rawFee === "number" ? rawFee : parseFloat(rawFee);

  // Jika parsedFee NaN/Invalid, otomatis fallback ke 150000
  const consultationFee = (!isNaN(parsedFee) && parsedFee > 0) ? parsedFee : 150000;

  // Formatter Rupiah
  const currency = new Intl.NumberFormat(locale === "en" ? "en-US" : "id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
  const appliedCoupon = couponQuote?.coachId === coach?.id ? couponQuote : null;
  const text = (id: string, en: string) => locale === "en" ? en : id;
  const couponMessages: Record<string, string> = {
    COUPON_INVALID: text("Kupon tidak valid, di luar periode, atau tidak berlaku untuk coach ini.", "This coupon is invalid, outside its campaign dates, or unavailable for this coach."),
    COUPON_EXHAUSTED: text("Kuota kupon sudah habis.", "This coupon has reached its usage limit."),
    COUPON_ALREADY_USED: text("Akun ini sudah mencapai batas pemakaian kupon.", "This account has reached its coupon usage limit."),
    COUPON_PRICE_CHANGED: text("Harga berubah. Pakai ulang kupon untuk melihat total terbaru.", "The price changed. Apply the coupon again to see the new total."),
    COUPON_COACH_INELIGIBLE: text("Kupon ini tidak berlaku untuk coach ini. Pilih coach lain untuk memakai kupon.", "This coupon does not apply to this coach. Choose another coach to use it."),
    COUPON_COACH_LIMIT_REACHED: text("Kuota campaign untuk coach ini sudah habis. Pilih coach lain untuk memakai kupon.", "This coach has reached the campaign limit. Choose another coach to use your coupon."),
  };


  useEffect(() => {
    let pollingInterval: any;

    if (isOpen && isSuccess && registrationId && !paymentConfirmed) {
      pollingInterval = setInterval(async () => {
        try {
          const response = await fetch(`/api/account/booking/${registrationId}`, { cache: "no-store" });
          if (response.status === 401) { clearInterval(pollingInterval); setSubmitError(locale === "en" ? "Your session expired. Sign in again to view payment status." : "Sesi Anda berakhir. Masuk kembali untuk melihat status pembayaran."); return; }
          if (!response.ok) return;
          const data = await response.json();
          if (data.payment_status === "SUCCESS" || data.payment_status === "PAID") {
            setPaymentConfirmed(true); clearInterval(pollingInterval);
          }
        } catch { /* Temporary network errors are retried on the next poll. */ }
      }, 4000);
    }

    return () => {
      if (pollingInterval) clearInterval(pollingInterval);
    };
  }, [isOpen, isSuccess, registrationId, paymentConfirmed, locale]);

  // Tutup tab pembayaran Xendit otomatis setelah pembayaran terkonfirmasi
  useEffect(() => {
    if (paymentConfirmed && paymentWindowRef.current && !paymentWindowRef.current.closed) {
      paymentWindowRef.current.close();
    }
  }, [paymentConfirmed]);


  // State untuk validasi checkbox syarat & ketentuan
  const [agreed, setAgreed] = useState({
    ethics: false,
    consistency: false,
    terms: false
  });

  if (!isOpen) return null;

  const applyCoupon = async () => {
    if (pending || appliedCoupon) return;
    if (!/^[A-Z0-9_-]{3,40}$/.test(couponCode.trim().toUpperCase())) {
      setCouponError(couponMessages.COUPON_INVALID);
      return;
    }
    if (!start("coupon")) return;
    setCouponError("");
    setCouponQuote(null);
    try {
      const { data } = await axios.post<CouponQuote>("/api/coach_registration", {
        action: "quote", coach_id: coach.id, couponCode,
      });
      setCouponQuote({ ...data, requestId: crypto.randomUUID(), coachId: coach.id });
    } catch (error) {
      const code = axios.isAxiosError(error) ? error.response?.data?.error : undefined;
      if (code === "AUTH_REQUIRED") router.push(`${prefix}/login?next=${encodeURIComponent(returnPath)}`);
      else setCouponError(couponMessages[code] || text("Kupon belum bisa diperiksa. Coba lagi.", "Could not check the coupon. Try again."));
    } finally {
      finish();
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending || !canSubmit || paymentStep !== "FORM" || paymentConfirmed) return;
    if (couponCode.trim() && !appliedCoupon) {
      setCouponError(text("Klik Pakai Kupon atau kosongkan kolom untuk lanjut.", "Apply the coupon or clear the field to continue."));
      return;
    }
    const formData = new FormData(e.currentTarget);
    const focusAreas = formData.getAll("focus_areas");

    const payload = {
      name: formData.get("name"),
      email: formData.get("email"),
      phone: formData.get("phone_number"),
      domicile: formData.get("domicile"),
      position: formData.get("position"),
      organization: formData.get("organization"),
      coach_id: coach?.id,
      coaching_goal: formData.get("coaching_goal"),
      focus_areas: focusAreas,
      expected_result: formData.get("expected_result"),
      language_preference: formData.get("language_preference"),
      gender_preference: formData.get("gender_preference"),
      industry_preference: formData.get("industry_preference"),
      session_format: formData.get("session_format"),
      session_frequency: formData.get("session_frequency"),
      readiness_to_start: formData.get("readiness_to_start"),
      ethics_agreement: agreed.ethics,
      consistency_agreement: agreed.consistency,
      terms_conditions: agreed.terms,
      ...(appliedCoupon && {
        couponCode,
        originalAmount: appliedCoupon.originalAmount, finalAmount: appliedCoupon.finalAmount,
      }),
    };

    if (!focusAreas.length) {
      setSubmitError(locale === "en" ? "Select at least one focus area." : "Pilih setidaknya satu area fokus.");
      return;
    }
    if (!start("booking")) return;
    let requestId = appliedCoupon?.requestId ?? bookingRequests.current.get(coach.id);
    if (!requestId) {
      requestId = crypto.randomUUID();
      bookingRequests.current.set(coach.id, requestId);
    }
    setSubmitError("");
    try {
      const res = await axios.post('/api/coach_registration', { ...payload, requestId }, { timeout: 25_000 });
      if (res.data.complimentary) {
        setComplimentary(true);
        setPaymentConfirmed(true);
      } else if (res.data.paymentUrl) {
        if (!appliedCoupon) bookingRequests.current.delete(coach.id);
        setRegistrationId(res.data.id);
        setPaymentUrl(res.data.paymentUrl); // URL Xendit sudah siap di background
        setPaymentStep("CHOOSE"); // <--- PINDAH KE PILIHAN PEMBAYARAN
        setIsSuccess(true);
      }
    } catch (err) {
      const response = axios.isAxiosError(err) ? err.response : undefined;
      const code = response?.data?.error;
      if (code === "AUTH_REQUIRED") router.push(`${prefix}/login?next=${encodeURIComponent(returnPath)}`);
      else if (code === "COACH_CANNOT_BOOK") setSubmitError(locale === "en" ? "Coach accounts cannot book sessions." : "Akun coach tidak bisa melakukan booking.");
      else if (code === "PROFILE_INCOMPLETE") router.push(`${prefix}/account?next=${encodeURIComponent(returnPath)}`);
      else if (couponMessages[code]) {
        setCouponQuote(null);
        setCouponError(couponMessages[code]);
      }
      else if (code === "PAYMENT_SETUP_PENDING") setSubmitError(text("Tautan pembayaran sedang disiapkan. Coba lagi sebentar lagi atau cek Riwayat Booking.", "Your payment link is being prepared. Try again shortly or check Booking History."));
      else if (code === "PAYMENT_SETUP_FAILED") setSubmitError(text("Booking tersimpan, tetapi tautan pembayaran belum tersedia. Buka Riwayat Booking dan hubungi admin sebelum membuat booking baru.", "Your booking is saved, but payment setup failed. Open Booking History and contact admin before booking again."));
      else if (!response || response.status >= 500) setSubmitError(text("Server belum bisa mengonfirmasi booking. Cek Riwayat Booking atau coba kirim ulang dari formulir ini.", "The server could not confirm your booking. Check Booking History or retry from this form."));
      else setSubmitError(text("Booking belum dapat diproses. Periksa data Anda dan coba lagi.", "Could not process your booking. Please check your details and try again."));
    } finally {
      finish();
    }
  };

  // Cek apakah semua syarat sudah dicentang
  const canSubmit = agreed.ethics && agreed.consistency && agreed.terms;

  return (

    <div ref={modalRef} role="dialog" aria-modal="true" aria-labelledby="booking-modal-title" className="modal show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 9999, backdropFilter: 'blur(4px)' }}>
      <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable" style={{width: "calc(100% - 2rem)" , maxWidth: "960px" ,  marginInline: "auto" }}>
        <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '15px'}}>
          <div className="modal-header bg-light p-4">
            <h4 id="booking-modal-title" className="fw-bold mb-0" style={{ color: '#ff7403' }}>{locale === "en" ? "Book a Coaching Session" : "Booking Sesi Coaching"}</h4>
            <button type="button" aria-label={locale === "en" ? "Close" : "Tutup"} className="btn-close" onClick={onClose}></button>
          </div>

          <div className="modal-body p-4">
            {submitError && <div className="alert alert-danger" role="alert">{submitError} <Link href={`${prefix}/account?tab=history`}>{locale === "en" ? "Booking History" : "Riwayat Booking"}</Link></div>}
            {paymentStep === "FORM" && !paymentConfirmed && !profileError && (profileLoading || !profileValidated) && <p role="status">{locale === "en" ? "Loading your profile…" : "Memuat profil Anda…"}</p>}
            {paymentStep === "FORM" && !paymentConfirmed && (profileError || (account && account.missing.length > 0)) && <div className="alert alert-warning"><p>{locale === "en" ? "Sign in and complete your name, phone number and domicile before booking." : "Masuk dan lengkapi nama, nomor telepon, serta domisili sebelum booking."}</p><Link href={`${prefix}/${profileError?.message === "AUTH_REQUIRED" ? "login" : "account"}?next=${encodeURIComponent(returnPath)}`}>{locale === "en" ? "Continue to My Account" : "Lanjutkan ke Akun Saya"}</Link></div>}
            {paymentStep === "FORM" && !paymentConfirmed && profileValidated && account && !account.missing.length && !profileError && (
              <form onSubmit={handleSubmit} className="row g-3">
                {/* SEKSI 1: DATA DIRI */}
                <h6 className="fw-bold border-bottom pb-2" style={{ color: '#ff7403' }}>{t("Personal Information", locale)}</h6>
                <div className="col-md-6">
                  <label htmlFor="booking-name" className="small text-muted mb-1">{t("Full Name", locale)}</label>
                  <input id="booking-name" readOnly value={account.profile.nama_lengkap} name="name" className="form-control" placeholder={t("Full Name", locale) as string + " *"} required />
                </div>
                <div className="col-md-6">
                  <label htmlFor="booking-email" className="small text-muted mb-1">{t("Email Address", locale)}</label>
                  <input id="booking-email" readOnly value={account.email} name="email" type="email" className="form-control" placeholder={t("Email Address", locale) as string + " *"} required />
                </div>
                <div className="col-md-6">
                  <label htmlFor="booking-phone_number" className="small text-muted mb-1">{t("WhatsApp Number", locale)}</label>
                  <input id="booking-phone_number" readOnly value={account.profile.nomor_telpon || ""} name="phone_number" className="form-control" placeholder={t("WhatsApp Number", locale) as string + " *"} required />
                </div>
                <div className="col-md-6">
                  <label htmlFor="booking-domicile" className="small text-muted mb-1">{t("Domicile", locale)}</label>
                  <input id="booking-domicile" readOnly value={account.profile.alamat_domisili || ""} name="domicile" className="form-control" placeholder={t("Domicile", locale) as string + " *"} required />
                </div>
                <div className="col-md-6">
                  <label htmlFor="booking-position" className="small text-muted mb-1">{t("Current Position", locale)}</label>
                  <input id="booking-position" readOnly value={account.profile.peran_saat_ini || ""} name="position" className="form-control" placeholder={t("Current Position", locale) as string} />
                </div>
                <div className="col-md-6">
                  <label htmlFor="booking-organization" className="small text-muted mb-1">{t("Organization / Company", locale)}</label>
                  <input id="booking-organization" readOnly value={account.profile.organisasi_perusahaan || ""} name="organization" className="form-control" placeholder={t("Organization / Company", locale) as string} />
                </div>

                <div className="col-12"><Link href={`${prefix}/account?next=${encodeURIComponent(returnPath)}`} onClick={onClose}>{locale === "en" ? "Edit Profile" : "Edit Profil"}</Link><p className="small text-muted mt-2">{locale === "en" ? "Personal details are filled from your saved profile." : "Informasi pribadi diisi otomatis dari profil tersimpan Anda."}</p></div>
                {/* SEKSI 2: TUJUAN & KEBUTUHAN */}
                <h6 className="fw-bold border-bottom pb-2 mt-4" style={{ color: '#ff7403' }}>{t("Coaching Goals & Needs", locale)}</h6>
                <div className="col-12">
                  <label className="small mb-1 fw-semibold">{t("What drives you to seek coaching now? *", locale)}</label>
                  <textarea name="coaching_goal" className="form-control" rows={2} required></textarea>
                </div>
                <div className="col-12">
                  <label className="small mb-1 fw-semibold">{t("Focus areas you want to develop: *", locale)}</label>
                  <div className="d-flex flex-wrap gap-3">
                    {["Leadership", "Career Transition", "Personal Growth", "Wellbeing", "Business Development", "Team / Organizational"].map(item => (
                      <div key={item} className="form-check">
                        <input className="form-check-input" type="checkbox" name="focus_areas" value={item} id={item} />
                        <label className="form-check-label small" htmlFor={item}>{t(item, locale)}</label>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="col-12">
                  <label className="small mb-1 fw-semibold">{t("What kind of result do you want to achieve? *", locale)}</label>
                  <textarea name="expected_result" className="form-control" rows={2} required></textarea>
                </div>

                {/* SEKSI 3: PREFERENSI & LOGISTIK */}
                <h6 className="fw-bold border-bottom pb-2 mt-4" style={{ color: '#ff7403' }}>{t("Coach Preference & Logistics", locale)}</h6>
                <div className="col-md-6">
                  <label className="small mb-1 fw-semibold">{t("Session language preference: *", locale)}</label>
                  <select name="language_preference" className="form-select shadow-none" required>
                    <option value="Bahasa Indonesia">{t("Bahasa Indonesia", locale)}</option>
                    <option value="English">{t("English", locale)}</option>
                    <option value="Bilingual">{t("Bilingual", locale)}</option>
                  </select>
                </div>

                <div className="col-md-6">
                  <label className="small mb-1 fw-semibold">{t("Session format: *", locale)}</label>
                  <select name="session_format" className="form-select shadow-none" required>
                    <option value="Online">{t("Online", locale)}</option>
                    <option value="Offline">{t("Offline", locale)}</option>
                    <option value="Hybrid">{t("Hybrid", locale)}</option>
                  </select>
                </div>

                <div className="col-md-6">
                  <label className="small mb-1 fw-semibold">{t("Session frequency: *", locale)}</label>
                  <select name="session_frequency" className="form-select shadow-none" required>
                    <option value="Weekly">{t("Weekly", locale)}</option>
                    <option value="Bi-weekly">{t("Bi-weekly", locale)}</option>
                    <option value="Monthly">{t("Monthly", locale)}</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="small mb-1 fw-semibold">{t("Readiness to start: *", locale)}</label>
                  <select name="readiness_to_start" className="form-select shadow-none" required>
                    <option value="Immediately">{t("Immediately", locale)}</option>
                    <option value="Within 1 month">{t("Within 1 month", locale)}</option>
                    <option value="Planning for future">{t("Planning for future", locale)}</option>
                  </select>
                </div>

                {/* SEKSI 4: KOMITMEN & ETIKA (Hanya sebagai syarat daftar) */}
                {/* SEKSI 4: KOMITMEN & ETIKA */}
                <h6 className="fw-bold border-bottom pb-2 mt-4" style={{ color: '#ff7403' }}>{t("Commitment & Ethics", locale)}</h6>
                <div className="col-12">
                  <div className="form-check mb-2">
                    <input
                      className="form-check-input shadow-none"
                      type="checkbox"
                      id="ethic"
                      checked={agreed.ethics}
                      onChange={(e) => setAgreed({ ...agreed, ethics: e.target.checked })}
                    />
                    <label className="form-check-label small" htmlFor="ethic" style={{ fontSize: "13px" }}>
                      {t("I understand that this is an introductory session and a discussion to prepare session, not a coaching session. *", locale)}
                    </label>
                  </div>
                  <div className="form-check mb-2">
                    <input
                      className="form-check-input shadow-none"
                      type="checkbox"
                      id="consist"
                      checked={agreed.consistency}
                      onChange={(e) => setAgreed({ ...agreed, consistency: e.target.checked })}
                    />
                    <label className="form-check-label small" htmlFor="ethic" style={{ fontSize: "13px" }}>
                      {t("I am willing to attend the sessions consistently and am committed to doing so *", locale)}
                    </label>
                  </div>
                  <div className="form-check mb-3">
                    <input
                      className="form-check-input shadow-none"
                      type="checkbox"
                      id="terms"
                      checked={agreed.terms}
                      onChange={(e) => setAgreed({ ...agreed, terms: e.target.checked })}
                    />
                    <label className="form-check-label small" htmlFor="ethic" style={{ fontSize: "13px" }}>
                      {t("I agree to the applicable terms and conditions *", locale)}
                    </label>
                  </div>
                  <a href={`${prefix}/terms-conditions`} target="_blank" rel="noopener noreferrer" className="small text-primary">{t("Read the terms and conditions Samaloop", locale)}</a>
                </div>

                {/* RINCIAN BIAYA (Bukan dalam bentuk Button) */}
                <div className="col-12 mt-4">
                  <div className="p-3 rounded-3" style={{ backgroundColor: '#fff0e3', border: '1px dashed #dee2e6' }}>
                    <div className="d-flex justify-content-between align-items-center">
                      <div>
                        <span className="fw-bold d-block" style={{ color: '#0055A5' }}>{locale === "en" ? "Initial Consultation Fee" : "Biaya Konsultasi Awal"}</span>
                        <small className="text-muted">{t("Administrative fee for connecting with the coach and the introductory session via Zoom meeting.", locale)}</small>
                      </div>
                      <div className="text-end">
                        <span className="fs-5 fw-bold text-dark">{currency.format(appliedCoupon?.originalAmount ?? consultationFee)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3">
                    <label className="form-label" htmlFor="booking-coupon">{text("Kode Kupon", "Coupon Code")}</label>
                    <div className="input-group">
                      <input
                        id="booking-coupon"
                        className="form-control"
                        autoComplete="off"
                        maxLength={40}
                        value={couponCode}
                        disabled={checkingCoupon || loading}
                        onChange={(event) => {
                          setCouponCode(event.target.value);
                          setCouponQuote(null);
                          setCouponError("");
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            if (!checkingCoupon && !loading && !appliedCoupon) void applyCoupon();
                          }
                        }}
                      />
                      <PendingButton className="btn btn-outline-secondary" disabled={loading || !!appliedCoupon} onClick={applyCoupon} pending={checkingCoupon} pendingLabel={text("Memeriksa…", "Checking…")}>
                        {text("Pakai Kupon", "Apply Coupon")}
                      </PendingButton>
                    </div>
                    {couponError && <p className="text-danger small mt-2 mb-0" role="alert">{couponError}</p>}
                    {appliedCoupon && (
                      <div className="mt-2" role="status">
                        <div className="d-flex justify-content-between">
                          <span>{text("Potongan kupon", "Coupon discount")}</span>
                          <span>−{currency.format(appliedCoupon.discountAmount)}</span>
                        </div>
                        <div className="d-flex justify-content-between fw-bold">
                          <span>{text("Total", "Total")}</span>
                          <span>{currency.format(appliedCoupon.finalAmount)}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <p className="mt-2 mb-0" style={{ fontSize: '11.5px', color: '#6c757d', fontStyle: 'italic', lineHeight: '1.4' }}>
                    * {locale === "en"
                      ? "Please note: This initial payment is for the consultation session only. Package coaching fees (if applicable) will be discussed separately after your consultation."
                      : "Catatan: Pembayaran awal ini hanya untuk sesi konsultasi. Biaya paket coaching selanjutnya (jika ada) akan dibahas terpisah setelah sesi konsultasi selesai."
                    }
                  </p>
                </div>

                <div className="col-12 mt-4 text-end">
                  <PendingButton
                    type="submit"
                    disabled={checkingCoupon || !canSubmit}
                    className="btn btn-primary px-5 py-2"
                    pending={loading}
                    pendingLabel={text("Memproses booking…", "Processing booking…")}
                  >
                    {appliedCoupon?.finalAmount === 0 ? text("Konfirmasi Booking", "Confirm Booking") : t("Submit Application", locale)}
                  </PendingButton>
                  {!canSubmit && <p className="text-danger small mt-2 text-end">{locale === "en" ? "Accept the agreements above to continue." : "Setujui pernyataan di atas untuk melanjutkan."}</p>}
                </div>
              </form>
            )}
            {/* STEP 2: PILIH METODE PEMBAYARAN */}
            {paymentStep === "CHOOSE" && !paymentConfirmed && (
              <div className="text-center py-4">
                <h5 className="fw-bold mb-4">{locale === "en" ? "Complete Your Payment" : "Selesaikan Pembayaran Anda"}</h5>
                <div className="row g-3">

                  {/* OPSI XENDIT */}
                  <div className="col-12">
                    <button type="button"
                      className="w-100 bg-white p-3 border rounded-3 shadow-sm d-flex align-items-center justify-content-between"
                      style={{ cursor: 'pointer', borderLeft: '5px solid #0055A5' }}
                      onClick={() => {
                        setPaymentStep("XENDIT_PENDING");
                        paymentWindowRef.current = window.open(paymentUrl as string, '_blank');
                      }}
                    >
                      <div className="d-flex align-items-center gap-3">
                        <IoCardOutline size={30} color="#0055A5" />
                        <div className="text-start">
                          <p className="mb-0 fw-bold">Otomatis (E-Wallet, VA, QRIS)</p>
                          <small className="text-muted">Konfirmasi instan via Xendit</small>
                        </div>
                      </div>
                      <span className="badge bg-primary">{locale === "en" ? "Recommended" : "Rekomendasi"}</span>
                    </button>
                  </div>

                </div>
              </div>
            )}

            {/* STEP 3A: XENDIT PENDING (Tampilan yang lama) */}
            {paymentStep === "XENDIT_PENDING" && !paymentConfirmed && (
              <div className="text-center py-5">
                <IoCardOutline size={80} color="#0055A5" className="mb-3 animate__animated animate__pulse animate__infinite" />
                <h4 className="fw-bold" role="status"><LoadingSpinner /> {text("Menunggu Pembayaran Otomatis", "Waiting for Payment")}</h4>
                <p>Silakan selesaikan pembayaran pada tab yang baru dibuka.</p>
                <button
                  type="button"
                  className="btn btn-primary mt-3"
                  onClick={() => {
                    paymentWindowRef.current = window.open(paymentUrl as string, '_blank');
                  }}
                >
                  Buka Kembali Halaman Xendit
                </button>
                <button className="btn btn-link d-block mx-auto mt-2" onClick={() => setPaymentStep("CHOOSE")}>{locale === "en" ? "Back" : "Kembali"}</button>
              </div>
            )}

            {/* STEP FINAL: SUKSES (Tampilan centang hijau) */}
            {paymentConfirmed && (
              <div className="text-center py-5">
                <IoCheckmarkCircle size={80} color="#28a745" className="mb-3" />
                <h4 className="fw-bold">{complimentary ? text("Booking Terkonfirmasi · Rp0", "Booking Confirmed · Rp0") : text("Pembayaran Berhasil!", "Payment Successful!")}</h4>
                <p>{locale === "en" ? "Your session is now Waiting Schedule. Coordinate with admin through Booking History." : "Status sesi Anda kini Waiting Schedule. Koordinasikan jadwal dengan admin melalui Riwayat Booking."}</p>
                <Link className="btn btn-outline-secondary me-2" href={`${prefix}/account?tab=history`}>{locale === "en" ? "Booking History" : "Riwayat Booking"}</Link>
                <button className="btn btn-primary" onClick={onClose}>Selesai</button>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
};
export default CoachingModal;
