"use client";

import Image from "next/image";
import { FiChevronRight } from "react-icons/fi";
import useSWR from "swr";
import axios from "axios";

import LocalizedLink from "@/components/LocalizedLink";
import { useLocale } from "@/context/LocaleContext";
import { t } from "@/helper/helper";
import styles from "./AboutUs.module.css";

type LocalizedText = {
  id: string;
  en: string;
};

type AboutContent = {
  left: { image: string; info: LocalizedText };
  right: {
    header: LocalizedText;
    feature: { image: string; info: LocalizedText }[];
    footer: { title: LocalizedText; body: LocalizedText };
  };
};

export default function AboutUs({ standalone = false }: { standalone?: boolean }) {
  const { locale } = useLocale();
  const language = locale === "en" ? "en" : "id";
  const { data } = useSWR<{ data: { data: AboutContent }[] }>(
    "/api/info?id=About Us",
    async (url: string) => (await axios.get(url)).data
  );
  const content = data?.data?.[0]?.data;
  const Heading = standalone ? "h1" : "h2";
  const CtaHeading = standalone ? "h2" : "h3";

  return (
    <section
      id="about-us"
      className={standalone ? `${styles.section} ${styles.standalone}` : styles.section}
      aria-labelledby="about-title"
      lang={language}
    >
      <div className={styles.inner}>
        <Heading id="about-title" className={styles.title}>{t("About Us", language)}</Heading>
        {content && (
          <>
            <div className={styles.overview}>
              <figure className={styles.figure}>
                <Image
                  src={content.left.image}
                  alt=""
                  width={926}
                  height={571}
                  sizes="(max-width: 991px) calc(100vw - 32px), (max-width: 1216px) 41vw, 483px"
                />
                <figcaption className={styles.caption}>
                  <q>{content.left.info[language]}</q>
                </figcaption>
              </figure>

              <div className={styles.details}>
                <Image src="/images/logo.png" alt="Samaloop" width={300} height={92} className={styles.logo} />
                <p className={styles.intro}>{content.right.header[language]}</p>
                <ul className={styles.features}>
                  {content.right.feature.map((feature, index) => (
                    <li key={index} className={styles.feature}>
                      <Image src={feature.image} alt="" width={40} height={40} />
                      <span>{feature.info[language]}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className={styles.cta}>
              <div>
                <CtaHeading className={styles.ctaTitle}>{content.right.footer.title[language]}</CtaHeading>
                <p className={styles.ctaCopy}>{content.right.footer.body[language]}</p>
              </div>
              <LocalizedLink href="/search" className={styles.ctaLink}>
                {t("Find a Coach", language)} <FiChevronRight aria-hidden="true" />
              </LocalizedLink>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
