"use client";

import PendingButton from "@/components/PendingButton";
import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FiSearch } from "react-icons/fi";
import useSWR from "swr";
import axios from "axios";

import { useLocale } from "@/context/LocaleContext";
import { t } from "@/helper/helper";
import styles from "./FormSearch.module.css";

export default function FormSearch() {
  const { locale } = useLocale();
  const router = useRouter();
  const [searching, startSearch] = useTransition();
  const [keyword, setKeyword] = useState("");
  const { data } = useSWR<{ data: { data: { id: string; en: string } }[] }>(
    "/api/info?id=Search",
    async (url: string) => (await axios.get(url)).data
  );
  const searchCopy = data?.data?.[0]?.data;
  const description = locale === "en" ? searchCopy?.en : searchCopy?.id;

  function searchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (searching) return;
    const params = new URLSearchParams({ keyword });
    startSearch(() => router.push(`${locale === "en" ? "/en" : ""}/search?${params}`));
  }

  return (
    <section id="form-search" className={styles.search} aria-labelledby="search-title">
      <div>
        <h2 id="search-title">{t("Find a Coach", locale)}</h2>
        {description && <p>{description}</p>}
      </div>
      <form onSubmit={searchSubmit} role="search" aria-labelledby="search-title" className={styles.form}>
        <label htmlFor="home-coach-keyword" className="visually-hidden">
          {t("Find Your Preferred Coach", locale)}
        </label>
        <div className={styles.input}>
          <FiSearch aria-hidden="true" />
          <input
            id="home-coach-keyword"
            type="search"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={t("Find Your Preferred Coach", locale)}
          />
        </div>
        <PendingButton type="submit" pending={searching} pendingLabel={locale === "en" ? "Searching…" : "Mencari…"}>{t("Search", locale)}</PendingButton>
      </form>
    </section>
  );
}
