"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FiArrowLeft, FiArrowRight, FiArrowUpRight } from "react-icons/fi";
import { Swiper, SwiperSlide } from "swiper/react";
import { A11y, Navigation } from "swiper/modules";
import useSWR from "swr";
import axios from "axios";

import AboutUs from "@/components/AboutUs";
import CardCoach from "@/components/CardCoach";
import ContactModal from "@/components/ContactModal";
import FormSearch from "@/components/FormSearch";
import Hero from "@/components/Hero";
import WelcomeBanner from "@/components/WelcomeBanner";
import styles from "./Home.module.css";

type Coach = { id: string; slug: string; name: string };
type LeadContact = { name: string; email: string; phone: string };

export default function Home({ locale = "id" }: { locale?: "id" | "en" }) {
  const router = useRouter();
  const en = locale === "en";
  const prefix = en ? "/en" : "";
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCoach, setSelectedCoach] = useState<Coach | null>(null);
  const [shuffledCoaches, setShuffledCoaches] = useState<Coach[]>([]);
  const { data, error, mutate } = useSWR<{ data: Coach[] }>(
    "/api/coachs/list?random=true",
    async (url: string) => (await axios.get(url)).data
  );

  useEffect(() => {
    if (data?.data) {
      setShuffledCoaches([...data.data].sort(() => Math.random() - 0.5));
    }
  }, [data]);

  const handleProfileClick = (coach: Coach) => {
    if (localStorage.getItem("user_lead_contact")) {
      router.push(`${prefix}/coach/${coach.slug}`);
      return;
    }
    setSelectedCoach(coach);
    setIsModalOpen(true);
  };

  const handleModalSubmit = async (formData: LeadContact) => {
    if (!selectedCoach) return;

    try {
      await axios.post("/api/leads", {
        ...formData,
        coach_id: selectedCoach.id,
        coach_name: selectedCoach.name,
      });
      localStorage.setItem("user_lead_contact", formData.email);
    } catch (error) {
      console.error("Gagal menyimpan lead:", error);
    }
    setIsModalOpen(false);
    router.push(`${prefix}/coach/${selectedCoach.slug}`);
  };

  return (
    <main className={styles.home} lang={locale}>
      <WelcomeBanner locale={locale} />
      <Hero locale={locale} />

      <section id="campaign-banner" className={styles.campaign} aria-labelledby="campaign-title">
        <Link href={`${prefix}/register`} className={styles.campaignLink} aria-labelledby="campaign-action campaign-title">
          <div className={styles.campaignCopy}>
            <h2 id="campaign-title">
              {en ? "Get a Free coaching session" : "Gratis sesi coaching"}{" "}
              <span>{en ? "for the first 27 people" : "untuk 27 orang pertama"}</span>
            </h2>
            <p className={styles.campaignTerms}>
              {en ? "Terms and conditions apply." : "Syarat dan ketentuan berlaku."}
            </p>
            <span id="campaign-action" className={styles.campaignAction}>
              {en ? "Sign up now" : "Daftar sekarang"} <FiArrowUpRight aria-hidden="true" />
            </span>
          </div>
        </Link>
      </section>

      <FormSearch />

      <section id="home-coaches" className={styles.coaches} aria-labelledby="coaches-title">
        <div className={styles.coachHeader}>
          <h2 id="coaches-title">{en ? "Meet our coaches" : "Kenali coach kami"}</h2>
          <div className={styles.coachActions}>
            <Link href={`${prefix}/search`} className={styles.viewAll}>
              {en ? "View all coaches" : "Lihat semua coach"} <FiArrowRight aria-hidden="true" />
            </Link>
            {shuffledCoaches.length > 1 && (
              <div className={styles.arrows}>
                <button id="home-coaches-prev" type="button" aria-label={en ? "Previous coaches" : "Coach sebelumnya"}>
                  <FiArrowLeft aria-hidden="true" />
                </button>
                <button id="home-coaches-next" type="button" aria-label={en ? "Next coaches" : "Coach berikutnya"}>
                  <FiArrowRight aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>

        {shuffledCoaches.length > 0 ? (
          <Swiper
            className={styles.carousel}
            modules={[A11y, Navigation]}
            a11y={{
              prevSlideMessage: en ? "Previous coaches" : "Coach sebelumnya",
              nextSlideMessage: en ? "Next coaches" : "Coach berikutnya",
              slideLabelMessage: "{{index}} / {{slidesLength}}",
            }}
            spaceBetween={16}
            breakpoints={{
              640: { slidesPerView: 2, spaceBetween: 20 },
              1024: { slidesPerView: 3, spaceBetween: 24 },
            }}
            navigation={{ prevEl: "#home-coaches-prev", nextEl: "#home-coaches-next" }}
          >
            {shuffledCoaches.map((coach) => (
              <SwiperSlide key={coach.id}>
                <CardCoach coach={coach} onProfileClick={() => handleProfileClick(coach)} />
              </SwiperSlide>
            ))}
          </Swiper>
        ) : (
          <div className={styles.coachStatus} role="status">
            {error ? (
              <>
                <p>{en ? "Coach profiles could not be loaded." : "Profil coach belum bisa dimuat."}</p>
                <button type="button" onClick={() => void mutate().catch(() => {})}>
                  {en ? "Try again" : "Coba lagi"}
                </button>
              </>
            ) : (
              <p>{data?.data.length === 0
                ? (en ? "No coaches are currently listed." : "Belum ada coach yang ditampilkan.")
                : (en ? "Loading coach profiles…" : "Memuat profil coach…")}</p>
            )}
          </div>
        )}
      </section>

      <AboutUs />

      <ContactModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleModalSubmit}
        coachName={selectedCoach?.name}
        locale={locale}
      />
    </main>
  );
}
