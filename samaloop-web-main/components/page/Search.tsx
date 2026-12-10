"use client";

import PendingButton, { LoadingSpinner } from "@/components/PendingButton";
import RetryButton from "@/components/RetryButton";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { FiChevronDown, FiChevronLeft, FiChevronRight, FiSearch, FiSliders, FiX } from "react-icons/fi";
import { GoHome } from "react-icons/go";
import useSWR from "swr";
import axios from "axios";

import CardCoach, { type DirectoryCoach } from "@/components/CardCoach";
import LocalizedLink from "@/components/LocalizedLink";
import { useLocale } from "@/context/LocaleContext";
import { t } from "@/helper/helper";
import type { CoachOption, LocalizedText } from "@/lib/coach/model";
import styles from "./Search.module.css";

type FilterOption = CoachOption & { abbreviation?: string | null };
type OptionsResponse = { data: FilterOption[] | null };
type FilterKey = "method" | "hour" | "client" | "year" | "clientType" | "specialities" | "price" | "credential";
type Filters = Partial<Record<FilterKey, string[]>>;
type SearchState = { keyword: string; filters: Filters; page: number };
type CoachResults = { data: DirectoryCoach[]; count: number; pageTotal: number };

const fetcher = async (url: string) => (await axios.get(url)).data;

function optionLabel(option: FilterOption | undefined, locale: "en" | "id", id: string) {
  const name = option?.name;
  const label = typeof name === "string" ? name : name?.[locale] || name?.id || name?.en;
  return label && option?.abbreviation ? `${label} (${option.abbreviation})` : label || id;
}

function paginationRange(page: number, total: number) {
  if (total <= 5) return Array.from({ length: total }, (_, index) => index + 1);
  if (page <= 3) return [1, 2, 3, 4, "next-gap", total] as const;
  if (page >= total - 2) return [1, "prev-gap", total - 3, total - 2, total - 1, total] as const;
  return [1, "prev-gap", page - 1, page, page + 1, "next-gap", total] as const;
}

export default function Search() {
  const { locale } = useLocale();
  const language = locale === "en" ? "en" : "id";
  const en = language === "en";
  const searchParams = useSearchParams();
  const urlKeyword = searchParams.get("keyword") ?? "";
  const urlSpecialities = searchParams.get("specialities") ?? "";
  const [keyword, setKeyword] = useState(urlKeyword);
  const [draftFilters, setDraftFilters] = useState<Filters>(() => ({
    specialities: urlSpecialities.split(",").filter(Boolean),
  }));
  const [search, setSearch] = useState<SearchState>(() => ({
    keyword: urlKeyword,
    filters: draftFilters,
    page: 1,
  }));
  const [searchAction, setSearchAction] = useState<"keyword" | "filters" | "reset" | null>(null);
  const filterPanel = useRef<HTMLElement>(null);
  const closePanel = useRef<HTMLButtonElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const specialities = urlSpecialities.split(",").filter(Boolean);
    setKeyword(urlKeyword);
    setSearchAction(null);
    setDraftFilters((current) => ({ ...current, specialities }));
    setSearch((current) => ({
      keyword: urlKeyword,
      filters: { ...current.filters, specialities },
      page: 1,
    }));
  }, [searchParams, urlKeyword, urlSpecialities]);

  const { data: info } = useSWR<{ data: { data: LocalizedText }[] }>("/api/info?id=Search", fetcher);
  const groups = [
    { key: "method", title: "Method", source: useSWR<OptionsResponse>("/api/methods", fetcher) },
    { key: "specialities", title: "Specialities", source: useSWR<OptionsResponse>("/api/specialities", fetcher) },
    { key: "price", title: "Price", source: useSWR<OptionsResponse>("/api/prices", fetcher) },
    { key: "credential", title: "Credentials", source: useSWR<OptionsResponse>("/api/credentials", fetcher) },
    { key: "year", title: "Coaching Experience", source: useSWR<OptionsResponse>("/api/years", fetcher) },
    { key: "hour", title: "Coaching Hours", source: useSWR<OptionsResponse>("/api/hours", fetcher) },
    { key: "clientType", title: "Client Type", source: useSWR<OptionsResponse>("/api/client-types", fetcher) },
    { key: "client", title: "Number of Clients", source: useSWR<OptionsResponse>("/api/clients", fetcher) },
  ] as const;

  const query = new URLSearchParams({ page: String(search.page), keyword: search.keyword });
  for (const { key } of groups) {
    const selected = search.filters[key];
    if (selected?.length) query.set(key, selected.join(","));
  }
  const results = useSWR<CoachResults>(`/api/coachs/list?${query}`, fetcher);

  const loadingResults = results.isLoading;
  useEffect(() => {
    if (!loadingResults) setSearchAction(null);
  }, [loadingResults, searchAction]);

  const appliedOptions = groups.flatMap(({ key, source }) =>
    (search.filters[key] ?? []).map((id) => ({
      key,
      id,
      label: optionLabel(source.data?.data?.find((option) => option.id === id), language, id),
    }))
  );
  const hasDraftFilters = groups.some(({ key }) => draftFilters[key]?.length);

  function applyKeyword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loadingResults) return;
    setSearchAction("keyword");
    setSearch((current) => ({ ...current, keyword, page: 1 }));
  }

  function toggleOption(key: FilterKey, id: string) {
    setDraftFilters((current) => {
      const selected = current[key] ?? [];
      return {
        ...current,
        [key]: selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id],
      };
    });
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loadingResults) return;
    setSearchAction("filters");
    setSearch((current) => ({ ...current, filters: draftFilters, page: 1 }));
    if (filterPanel.current?.classList.contains("show")) closePanel.current?.click();
  }

  function resetFilters() {
    if (loadingResults) return;
    setSearchAction("reset");
    setDraftFilters({});
    setSearch((current) => ({ ...current, filters: {}, page: 1 }));
  }

  function removeFilter(key: FilterKey, id: string) {
    if (loadingResults) return;
    setDraftFilters((current) => ({ ...current, [key]: current[key]?.filter((value) => value !== id) }));
    setSearch((current) => ({
      ...current,
      filters: { ...current.filters, [key]: current.filters[key]?.filter((value) => value !== id) },
      page: 1,
    }));
  }

  function changePage(page: number) {
    if (loadingResults || page === search.page) return;
    setSearch((current) => ({ ...current, page }));
    resultsHeading.current?.scrollIntoView({ block: "start" });
  }

  const description = info?.data?.[0]?.data?.[language];
  const formatNumber = new Intl.NumberFormat(en ? "en" : "id");
  const pageTotal = results.data?.pageTotal ?? 0;
  const count = results.data?.count ?? results.data?.data.length ?? 0;

  return (
    <main className={styles.page} lang={language}>
      <nav className={styles.breadcrumb} aria-label={en ? "Breadcrumb" : "Jejak navigasi"}>
        <LocalizedLink href="/">
          <GoHome aria-hidden="true" />
          {t("Home", language)}
        </LocalizedLink>
        <FiChevronRight aria-hidden="true" />
        <span aria-current="page">{t("Find a Coach", language)}</span>
      </nav>

      <header className={styles.heading}>
        <h1>{t("Find a Coach", language)}</h1>
        {description && <p>{description}</p>}
      </header>

      <div className={styles.toolbar}>
        <form role="search" onSubmit={applyKeyword} className={styles.search}>
          <label htmlFor="directory-keyword" className="visually-hidden">
            {en ? "Search by coach name" : "Cari berdasarkan nama coach"}
          </label>
          <FiSearch aria-hidden="true" />
          <input
            id="directory-keyword"
            type="search"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={en ? "Search coach name" : "Cari nama coach"}
          />
          <PendingButton className={styles.primary} type="submit" disabled={loadingResults} pending={loadingResults && searchAction === "keyword"} pendingLabel={en ? "Searching…" : "Mencari…"}>{t("Search", language)}</PendingButton>
        </form>
        <button
          className={styles.filterTrigger}
          type="button"
          data-bs-toggle="offcanvas"
          data-bs-target="#coach-filters"
          aria-controls="coach-filters"
        >
          <FiSliders aria-hidden="true" />
          {en ? "Filters" : "Filter"}
          {appliedOptions.length > 0 && <span className={styles.count}>{appliedOptions.length}</span>}
        </button>
      </div>

      <div className={styles.layout}>
        <aside
          ref={filterPanel}
          id="coach-filters"
          className={`offcanvas-lg offcanvas-bottom ${styles.filterPanel}`}
          tabIndex={-1}
          aria-labelledby="coach-filter-title"
        >
          <form className={styles.filterForm} onSubmit={applyFilters}>
            <div className={styles.filterHeader}>
              <h2 id="coach-filter-title">{en ? "Filters" : "Filter coach"}</h2>
              <PendingButton
                className={styles.reset}
                onClick={resetFilters}
                disabled={loadingResults || (!hasDraftFilters && appliedOptions.length === 0)}
                pending={loadingResults && searchAction === "reset"}
                pendingLabel={en ? "Resetting…" : "Mereset…"}
              >
                {t("Reset", language)}
              </PendingButton>
              <button
                ref={closePanel}
                type="button"
                className={styles.close}
                aria-label={en ? "Close filters" : "Tutup filter"}
                data-bs-dismiss="offcanvas"
                data-bs-target="#coach-filters"
              >
                <FiX aria-hidden="true" />
              </button>
            </div>

            <div className={styles.filterGroups}>
              {groups.map(({ key, title, source }) => {
                const options = source.data?.data ?? [];
                const selected = draftFilters[key] ?? [];
                return (
                  <details key={key} className={styles.group} open={key === "method"}>
                    <summary>
                      {t(title, language)}
                      {selected.length > 0 && <span className={styles.count}>{selected.length}</span>}
                      <FiChevronDown aria-hidden="true" />
                    </summary>
                    <div className={styles.options}>
                      {options.map((option) => (
                        <label key={option.id} className={styles.option}>
                          <input
                            type="checkbox"
                            checked={selected.includes(option.id)}
                            onChange={() => toggleOption(key, option.id)}
                          />
                          <span>{optionLabel(option, language, option.id)}</span>
                        </label>
                      ))}
                      {options.length === 0 && (
                        <p>{source.isLoading
                          ? (en ? "Loading options…" : "Memuat pilihan…")
                          : (en ? "No options available." : "Pilihan belum tersedia.")}</p>
                      )}
                    </div>
                  </details>
                );
              })}
            </div>
            <div className={styles.filterFooter}>
              <PendingButton className={styles.primary} type="submit" disabled={loadingResults} pending={loadingResults && searchAction === "filters"} pendingLabel={en ? "Applying filters…" : "Menerapkan filter…"}>{en ? "Apply filters" : "Terapkan filter"}</PendingButton>
            </div>
          </form>
        </aside>

        <section className={styles.results} aria-labelledby="coach-results-title">
          <div className={styles.resultsHeader}>
            <h2 ref={resultsHeading} id="coach-results-title">{en ? "Search results" : "Hasil pencarian"}</h2>
            {results.data && (
              <p role="status">{formatNumber.format(count)} {en ? (count === 1 ? "coach" : "coaches") : "coach ditemukan"}</p>
            )}
          </div>

          {appliedOptions.length > 0 && (
            <ul className={styles.activeFilters} aria-label={en ? "Active filters" : "Filter aktif"}>
              {appliedOptions.map(({ key, id, label }) => (
                <li key={`${key}:${id}`}>
                  <button
                    type="button"
                    aria-label={`${en ? "Remove filter" : "Hapus filter"}: ${label}`}
                    disabled={loadingResults}
                    onClick={() => removeFilter(key, id)}
                  >
                    {label} <FiX aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {results.error && !results.data ? (
            <div className={styles.status} role="status">
              <p>{en ? "Coach profiles could not be loaded." : "Profil coach belum bisa dimuat."}</p>
              <RetryButton className={styles.secondary} retry={results.mutate} en={en} />
            </div>
          ) : results.data ? (
            results.data.data.length > 0 ? (
              <div className={styles.grid}>
                {results.data.data.map((coach) => <CardCoach key={coach.id} coach={coach} />)}
              </div>
            ) : (
              <p className={styles.status} role="status">
                {en ? "No coaches found. Try a different name or remove a filter." : "Tidak ada coach yang cocok. Coba nama lain atau hapus salah satu filter."}
              </p>
            )
          ) : (
            <p className={styles.status} role="status"><LoadingSpinner /> {en ? "Loading coaches…" : "Memuat daftar coach…"}</p>
          )}

          {pageTotal > 1 && (
            <nav aria-label={en ? "Results pages" : "Halaman hasil"}>
              <ul className={styles.pagination}>
                <li>
                  <button type="button" aria-label={en ? "Previous page" : "Halaman sebelumnya"} onClick={() => changePage(search.page - 1)} disabled={loadingResults || search.page === 1}>
                    <FiChevronLeft aria-hidden="true" />
                  </button>
                </li>
                {paginationRange(search.page, pageTotal).map((item) => (
                  <li key={item}>
                    {typeof item === "number" ? (
                      <button type="button" aria-current={search.page === item ? "page" : undefined} disabled={loadingResults || search.page === item} onClick={() => changePage(item)}>
                        {item}
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={item === "prev-gap" ? (en ? "Go back 5 pages" : "Mundur 5 halaman") : (en ? "Go forward 5 pages" : "Maju 5 halaman")}
                        disabled={loadingResults}
                        onClick={() => changePage(item === "prev-gap" ? Math.max(1, search.page - 5) : Math.min(pageTotal, search.page + 5))}
                      >
                        &hellip;
                      </button>
                    )}
                  </li>
                ))}
                <li>
                  <button type="button" aria-label={en ? "Next page" : "Halaman berikutnya"} onClick={() => changePage(search.page + 1)} disabled={loadingResults || search.page >= pageTotal}>
                    <FiChevronRight aria-hidden="true" />
                  </button>
                </li>
              </ul>
            </nav>
          )}
        </section>
      </div>
    </main>
  );
}
