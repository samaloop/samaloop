"use client";
import { GoHome } from "react-icons/go";
import AboutUs from "@/components/AboutUs";
import LocalizedLink from "@/components/LocalizedLink";
import { t } from "@/helper/helper";
import { useLocale } from "@/context/LocaleContext";
import styles from "@/components/AboutUs.module.css";

export default function AboutUsPage() {
  const { locale } = useLocale();

  return (
    <main>
      <nav className={styles.breadcrumbs} aria-label={locale === "en" ? "Breadcrumb" : "Jejak navigasi"}>
        <ol className="breadcrumb">
          <li className="breadcrumb-item">
            <LocalizedLink href="/">
              <GoHome size={16} aria-hidden="true" />
              <span className="visually-hidden">{t("Home", locale)}</span>
            </LocalizedLink>
          </li>
          <li className="breadcrumb-item" aria-current="page">
            <LocalizedLink className="active" href="/about-us">
              {t("About Us", locale)}
            </LocalizedLink>
          </li>
        </ol>
      </nav>
      <AboutUs standalone />
    </main>
  );
}
