"use client";
import Link from "next/link";
import { useLocale } from "@/context/LocaleContext";
import { POLICY_VERSION } from "@/lib/auth/config";
import styles from "./Auth.module.css";

export default function AccountPolicy() {
  const { locale } = useLocale();
  const en = locale === "en";
  const prefix = en ? "/en" : "";
  return <main className={styles.account}>
    <h1>{en ? "Account Privacy Notice" : "Pemberitahuan Privasi Akun"}</h1>
    <p>{en ? "Version" : "Versi"}: {POLICY_VERSION}</p>
    <p>{en ? "This notice explains the public account feature operated by PT Linkar Indonesia Cendekia (Samaloop). Read it together with our Privacy Notice and Terms & Conditions." : "Pemberitahuan ini menjelaskan fitur akun publik yang dikelola PT Linkar Indonesia Cendekia (Samaloop). Bacalah bersama Kebijakan Privasi dan Syarat & Ketentuan kami."}</p>
    <h2>{en ? "What we collect and why" : "Data yang dikumpulkan dan tujuannya"}</h2>
    <p>{en ? "We use your name and email to create and administer your account, verify your email, and provide account recovery. Supabase Auth manages your password and authentication tokens. We record the time and versions of the registration policies you acknowledge. Phone, gender, location, role, and organization are not required to register." : "Kami menggunakan nama dan email untuk membuat dan mengelola akun, memverifikasi email, serta menyediakan pemulihan akun. Supabase Auth mengelola kata sandi dan token autentikasi Anda. Kami mencatat waktu serta versi kebijakan yang Anda setujui saat mendaftar. Nomor telepon, gender, domisili, jabatan, dan organisasi tidak diwajibkan untuk pendaftaran."}</p>
    <h2>{en ? "Sessions and service providers" : "Sesi dan penyedia layanan"}</h2>
    <p>{en ? "Essential cookies maintain your signed-in session and refresh it securely. Supabase provides authentication and database services; authentication emails are delivered through the project’s configured email service. These providers may process data outside your country. Booking a session involves additional information described in our existing Privacy Notice. Registration does not subscribe you to marketing emails." : "Cookie esensial menjaga dan memperbarui sesi masuk Anda. Supabase menyediakan layanan autentikasi dan basis data; email autentikasi dikirim melalui layanan email yang dikonfigurasi untuk platform. Penyedia ini dapat memproses data di luar negara Anda. Pemesanan sesi melibatkan data tambahan sebagaimana dijelaskan dalam Kebijakan Privasi kami. Pendaftaran akun tidak mendaftarkan Anda ke email pemasaran."}</p>
    <h2>{en ? "Your choices and account security" : "Pilihan Anda dan keamanan akun"}</h2>
    <p>{en ? "Use a unique password, confirm your email, and sign out on shared devices. You may request access, correction, or deletion of account data by contacting info@loop-indonesia.com from your registered email. We may need to verify your identity. Some transaction records may need to be retained for legal or accounting obligations; closing an account does not automatically remove these records." : "Gunakan kata sandi yang unik, konfirmasikan email, dan keluar dari akun pada perangkat bersama. Anda dapat meminta akses, koreksi, atau penghapusan data akun melalui info@loop-indonesia.com dari email terdaftar. Kami mungkin perlu memverifikasi identitas Anda. Sebagian catatan transaksi mungkin perlu disimpan untuk kewajiban hukum atau akuntansi; penutupan akun tidak otomatis menghapus catatan tersebut."}</p>
    <p>{en ? "Public registration is available to adults aged 18 and over. For questions about retention periods, international processing, or your privacy rights, contact our privacy team using the email above." : "Pendaftaran akun publik tersedia bagi pengguna berusia 18 tahun ke atas. Untuk pertanyaan mengenai masa penyimpanan, pemrosesan internasional, atau hak privasi Anda, hubungi tim kami melalui email di atas."}</p>
    <div className={styles.accountActions}><Link href={`${prefix}/privacy-policy`}>{en ? "Privacy Notice" : "Kebijakan Privasi"}</Link><Link href={`${prefix}/terms-conditions`}>{en ? "Terms & Conditions" : "Syarat & Ketentuan"}</Link><Link href={`${prefix}/register`}>{en ? "Create Account" : "Buat Akun"}</Link></div>
  </main>;
}
