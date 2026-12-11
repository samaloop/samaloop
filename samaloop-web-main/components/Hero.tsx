import Image from "next/image";
import { FiArrowDown, FiArrowUpRight } from "react-icons/fi";
import { t } from "@/helper/helper";
import coachingIllustration from "@/public/images/home-coaching-illustration.webp";
import styles from "./Hero.module.css";

const heroCopy = {
  id: {
    heading: `Mulai transformasi Anda hari ini dengan coach yang tepat`,
    description:
      "Temukan Profesional Coach dari Loop Institute of Coaching untuk membantu Anda mengenali, mengembangkan, dan memanfaatkan kekuatan unik Anda dalam mencapai kesuksesan pribadi dan profesional.",
  },
  en: {
    heading: "Start your transformation today with the right coach",
    description:
      "Find a professional coach from Loop Institute of Coaching to help you identify, develop, and use your unique strengths to achieve personal and professional success.",
  },
};

export default function Hero({ locale }: { locale: keyof typeof heroCopy }) {
  const { heading, description } = heroCopy[locale];

  return (
    <section id="home" className={styles.hero} lang={locale} aria-labelledby="home-title">
      <div className={styles.inner}>
        <div className={styles.copy}>
          <h1 id="home-title" className={styles.title} tabIndex={-1}>{heading}</h1>
          <p className={styles.description}>{description}</p>
          <div className={styles.actions}>
            <a className={styles.primary} href="#form-search">
              {t("Find a Coach", locale)} <FiArrowDown aria-hidden="true" />
            </a>
            <a className={styles.secondary} href="#about-us">
              {t("About Us", locale)} <FiArrowUpRight aria-hidden="true" />
            </a>
          </div>
        </div>
        <div className={styles.visual}>
          <Image src={coachingIllustration} alt="" priority sizes="(max-width: 767px) 92vw, (max-width: 1200px) 43vw, 520px" />
        </div>
      </div>
    </section>
  );
}
