"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Alert, Button, Card, Form, Spinner, Table } from "react-bootstrap";
import { FiChevronLeft, FiChevronRight, FiSearch } from "react-icons/fi";
import useSWR from "swr";
import { useBreadcrumb } from "@/app/context/BreadcrumbContext";
import { PageHeading } from "widgets";

type Account = {
  id: string | number;
  name: string | null;
  email: string | null;
  phone: string | null;
  campaign_active?: boolean;
  gender?: string | null;
  registered_at?: string | null;
};

type Directory = { rows: Account[]; total: number; pageSize: number };

const dates = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" });
const numbers = new Intl.NumberFormat("id-ID");

async function loadDirectory(url: string): Promise<Directory> {
  const response = await fetch(url);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? "Daftar akun belum bisa dimuat.");
  return data;
}

export default function AccountDirectory({ params }: { params: { kind: string } }) {
  const { kind } = params;
  const isCoach = kind === "coaches";
  const valid = isCoach || kind === "public-users";
  const title = isCoach ? "Akun Coach" : "User Publik";
  const { breadcrumbStore } = useBreadcrumb();
  const breadcrumbKind = useRef<string>();
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ kind, page: String(page), search });
  const { data, error, mutate } = useSWR<Directory>(
    valid ? `/api/accounts/directory?${query}` : null,
    loadDirectory,
    { shouldRetryOnError: false },
  );

  useEffect(() => {
    if (!valid || breadcrumbKind.current === kind) return;
    breadcrumbKind.current = kind;
    breadcrumbStore([{ href: "/user", title: "Dashboard" }, { href: `/user/accounts/${kind}`, title }]);
  }, [breadcrumbStore, kind, title, valid]);

  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  useEffect(() => {
    if (data && page > pageCount) setPage(pageCount);
  }, [data, page, pageCount]);

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(draft.trim());
  }

  if (!valid) return <Alert variant="warning">Daftar akun tidak ditemukan. <Link href="/user">Kembali ke Dashboard</Link></Alert>;

  return (
    <>
      <PageHeading heading={title} />
      <Card>
        <Card.Body>
          <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
            <Form onSubmit={applySearch} className="d-flex flex-wrap align-items-end gap-2">
              <Form.Group controlId="account-name-search">
                <Form.Label>Cari nama</Form.Label>
                <Form.Control type="search" value={draft} maxLength={100} onChange={event => setDraft(event.target.value)} />
              </Form.Group>
              <Button type="submit" className="d-inline-flex align-items-center gap-2"><FiSearch aria-hidden="true" /> Cari</Button>
              {search && (
                <Button variant="outline-secondary" onClick={() => { setDraft(""); setSearch(""); setPage(1); }}>
                  Reset
                </Button>
              )}
            </Form>
            {data && <span className="text-muted">{numbers.format(data.total)} {isCoach ? "akun coach" : "user publik"}</span>}
          </div>
          {error ? (
            <Alert variant="danger" className="mb-0">
              {error.message} <Button size="sm" variant="outline-danger" onClick={() => void mutate()}>Coba lagi</Button>
            </Alert>
          ) : !data ? (
            <Spinner size="sm" animation="border" role="status"><span className="visually-hidden">Memuat daftar akun</span></Spinner>
          ) : (
            <>
              <Table responsive hover className="align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th scope="col">Nama</th><th scope="col">Email</th><th scope="col">Nomor telepon</th>
                    {isCoach ? <th scope="col">Status Campaign</th> : <><th scope="col">Jenis kelamin</th><th scope="col">Tanggal registrasi</th></>}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map(account => (
                    <tr key={account.id}>
                      <th scope="row" className="fw-semibold text-break">{account.name || "—"}</th>
                      <td className="text-break">{account.email || "—"}</td>
                      <td className="text-nowrap">{account.phone || "—"}</td>
                      {isCoach ? (
                        <td className="text-nowrap">{account.campaign_active === true ? "Aktif" : account.campaign_active === false ? "Tidak aktif" : "—"}</td>
                      ) : (
                        <>
                          <td>{account.gender || "—"}</td>
                          <td className="text-nowrap">{account.registered_at ? dates.format(new Date(account.registered_at)) : "—"}</td>
                        </>
                      )}
                    </tr>
                  ))}
                  {!data.rows.length && (
                    <tr><td colSpan={isCoach ? 4 : 5} className="py-4 text-center text-muted">
                      {search ? "Nama tidak ditemukan." : "Belum ada akun."}
                    </td></tr>
                  )}
                </tbody>
              </Table>
              {pageCount > 1 && (
                <nav aria-label="Halaman daftar akun" className="d-flex flex-wrap align-items-center justify-content-end gap-2 mt-4">
                  <Button variant="outline-secondary" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)} aria-label="Halaman sebelumnya">
                    <FiChevronLeft aria-hidden="true" />
                  </Button>
                  <span>Halaman {page} dari {pageCount}</span>
                  <Button variant="outline-secondary" size="sm" disabled={page >= pageCount} onClick={() => setPage(page + 1)} aria-label="Halaman berikutnya">
                    <FiChevronRight aria-hidden="true" />
                  </Button>
                </nav>
              )}
            </>
          )}
        </Card.Body>
      </Card>
    </>
  );
}
