"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Alert, Button, Card, Col, Form, Modal, Nav, Row, Spinner, Table } from "react-bootstrap";
import useSWR from "swr";
import { PageHeading } from "widgets";
import { useBreadcrumb } from "app/context/BreadcrumbContext";
import { type Campaign, type Coupon, type CouponSettings, couponScopes } from "./model";

type Editor = { kind: "coupon"; item?: Coupon } | { kind: "campaign"; item?: Campaign };

const endpoint = "/api/coupons";
const wibDate = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short",
});
const wibOffset = 7 * 60 * 60 * 1000;

function wibInput(value: string) {
  return new Date(new Date(value).getTime() + wibOffset).toISOString().slice(0, 19);
}

function inputDate(value: string, previous?: string) {
  if (previous && value && value === wibInput(previous).slice(0, value.length)) {
    return new Date(previous).toISOString();
  }
  const date = new Date(`${value}+07:00`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? "Server belum bisa merespons. Coba lagi.");
  return data;
}

function SettingsEditor({ editor, settings, onClose, onSaved }: {
  editor: Editor;
  settings: CouponSettings;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const coupon = editor.kind === "coupon" ? editor.item : undefined;
  const campaign = editor.kind === "campaign" ? editor.item : undefined;
  const label = editor.kind === "coupon" ? "Kupon" : "Campaign";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? "").trim();
    const codes = editor.kind === "coupon" ? field("codes").toUpperCase().split(/\s+/).filter(Boolean) : [];
    const values = editor.kind === "campaign" ? {
      name: field("name"),
      max_uses_per_coach: Number(field("max_uses_per_coach")),
    } : {
      codes,
      discount_percent: Number(field("discount_percent")),
      starts_at: inputDate(field("starts_at"), coupon?.starts_at),
      ends_at: inputDate(field("ends_at"), coupon?.ends_at),
      max_uses: field("max_uses") ? Number(field("max_uses")) : null,
      max_uses_per_account: Number(field("max_uses_per_account")),
      campaign_id: field("campaign_id") || null,
      coach_scope: field("coach_scope"),
      coach_id: field("coach_id") || null,
      active: form.has("active"),
    };

    setSaving(true);
    setError("");
    try {
      await request(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resource: editor.kind, id: editor.item?.id, ...values }),
      });
      onSaved(codes.length > 1 ? `${codes.length} kode kupon disimpan.` : `${label} disimpan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Perubahan belum bisa disimpan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal show onHide={() => { if (!saving) onClose(); }} size={editor.kind === "coupon" ? "lg" : undefined}
      backdrop={saving ? "static" : true} keyboard={!saving} aria-labelledby="coupon-editor-title">
      <Form onSubmit={save}>
        <Modal.Header closeButton={!saving}>
          <Modal.Title id="coupon-editor-title">{editor.item ? "Edit" : "Tambah"} {label}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <fieldset disabled={saving}>
            {editor.kind === "campaign" ? (
              <>
                <Form.Group controlId="campaign-name" className="mb-3">
                  <Form.Label>Nama campaign</Form.Label>
                  <Form.Control name="name" defaultValue={campaign?.name} required />
                </Form.Group>
                <Form.Group controlId="campaign-coach-limit">
                  <Form.Label>Kuota maksimal per coach</Form.Label>
                  <Form.Control name="max_uses_per_coach" type="number" min={1} step={1}
                    defaultValue={campaign?.max_uses_per_coach ?? 1} required />
                  <Form.Text>Kuota ini dipakai bersama oleh semua kode yang terhubung ke campaign ini.</Form.Text>
                </Form.Group>
              </>
            ) : (
              <Row className="g-3">
                <Form.Group as={Col} xs={12} controlId="coupon-codes">
                  <Form.Label>{coupon ? "Kode kupon" : "Kode kupon (satu per baris)"}</Form.Label>
                  {coupon ? <Form.Control name="codes" defaultValue={coupon.code} pattern="[A-Za-z0-9_\-]{3,40}" required />
                    : <Form.Control as="textarea" name="codes" rows={3} required aria-describedby="coupon-code-help" />}
                  {!coupon && <Form.Text id="coupon-code-help">Tempel beberapa kode untuk menyimpan semuanya dengan pengaturan yang sama.</Form.Text>}
                </Form.Group>
                <Form.Group as={Col} md={6} controlId="coupon-start">
                  <Form.Label>Mulai (WIB)</Form.Label>
                  <Form.Control type="datetime-local" name="starts_at" step={1}
                    defaultValue={coupon && wibInput(coupon.starts_at)} required />
                </Form.Group>
                <Form.Group as={Col} md={6} controlId="coupon-end">
                  <Form.Label>Berakhir (WIB)</Form.Label>
                  <Form.Control type="datetime-local" name="ends_at" step={1}
                    defaultValue={coupon && wibInput(coupon.ends_at)} required />
                </Form.Group>
                <Form.Group as={Col} md={4} controlId="coupon-discount">
                  <Form.Label>Diskon (%)</Form.Label>
                  <Form.Control type="number" name="discount_percent" min={1} max={100} step={1}
                    defaultValue={coupon?.discount_percent} required />
                </Form.Group>
                <Form.Group as={Col} md={4} controlId="coupon-total-limit">
                  <Form.Label>Batas total per kode</Form.Label>
                  <Form.Control type="number" name="max_uses" min={1} step={1}
                    defaultValue={coupon?.max_uses ?? ""} placeholder="Tanpa batas" />
                </Form.Group>
                <Form.Group as={Col} md={4} controlId="coupon-account-limit">
                  <Form.Label>Batas per akun, per kode</Form.Label>
                  <Form.Control type="number" name="max_uses_per_account" min={1} step={1}
                    defaultValue={coupon?.max_uses_per_account ?? 1} required />
                </Form.Group>
                <Form.Group as={Col} md={6} controlId="coupon-scope">
                  <Form.Label>Cakupan coach</Form.Label>
                  <Form.Select name="coach_scope" defaultValue={coupon?.coach_scope ?? "all"}>
                    {Object.entries(couponScopes).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                  </Form.Select>
                </Form.Group>
                <Form.Group as={Col} md={6} controlId="coupon-coach">
                  <Form.Label>Batasi ke coach tertentu</Form.Label>
                  <Form.Select name="coach_id" defaultValue={coupon?.coach_id ?? ""}>
                    <option value="">Semua coach sesuai cakupan</option>
                    {settings.coaches.map(coach => (
                      <option key={coach.id} value={coach.id}>
                        {coach.name}{coach.status === "active" ? "" : " (nonaktif)"}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
                <Form.Group as={Col} md={8} controlId="coupon-campaign">
                  <Form.Label>Campaign</Form.Label>
                  <Form.Select name="campaign_id" defaultValue={coupon?.campaign_id ?? ""}>
                    <option value="">Tanpa kuota campaign</option>
                    {settings.campaigns.map(item => (
                      <option key={item.id} value={item.id}>{item.name} · {item.max_uses_per_coach} per coach</option>
                    ))}
                  </Form.Select>
                </Form.Group>
                <Col xs={12}>
                  <Form.Check id="coupon-active" name="active" label="Aktifkan kupon" defaultChecked={coupon?.active ?? false} />
                </Col>
              </Row>
            )}
          </fieldset>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" disabled={saving} onClick={onClose}>Batal</Button>
          <Button type="submit" disabled={saving}>{saving ? "Menyimpan…" : "Simpan"}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

function DeleteCouponDialog({ coupon, onClose, onDeleted }: {
  coupon: Coupon;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (deleting) return;
    setDeleting(true);
    setError("");
    try {
      const query = new URLSearchParams({ id: coupon.id });
      await request(`${endpoint}?${query}`, { method: "DELETE" });
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kupon belum bisa dihapus.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Modal show onHide={() => { if (!deleting) onClose(); }} backdrop={deleting ? "static" : true}
      keyboard={!deleting} aria-labelledby="coupon-delete-title" aria-describedby="coupon-delete-message">
      <Modal.Header closeButton={!deleting}>
        <Modal.Title id="coupon-delete-title">Yakin untuk hapus?</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && <Alert variant="danger">{error}</Alert>}
        <p id="coupon-delete-message" className="mb-0">
          Kode <strong>{coupon.code}</strong> akan dihapus dari daftar dan berhenti menerima klaim baru.
          Riwayat booking yang sudah memakai kupon tetap tersimpan.
        </p>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="outline-secondary" onClick={onClose} disabled={deleting} autoFocus>Batal</Button>
        <Button variant="danger" onClick={remove} disabled={deleting}>{deleting ? "Menghapus…" : "Ya, hapus"}</Button>
      </Modal.Footer>
    </Modal>
  );
}

export default function CouponsPage() {
  const { breadcrumbStore } = useBreadcrumb();
  const breadcrumbSet = useRef(false);
  const [tab, setTab] = useState<Editor["kind"]>("coupon");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [couponToDelete, setCouponToDelete] = useState<Coupon | null>(null);
  const [saved, setSaved] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ page: String(page), search });
  const { data, error, mutate } = useSWR<CouponSettings>(`${endpoint}?${query}`, request, { shouldRetryOnError: false });

  useEffect(() => {
    if (breadcrumbSet.current) return;
    breadcrumbSet.current = true;
    breadcrumbStore([{ href: "/user", title: "Dashboard" }, { href: "/user/coupons", title: "Kupon & Campaign" }]);
  }, [breadcrumbStore]);

  useEffect(() => {
    if (data && page > data.pageCount) setPage(data.pageCount);
  }, [data, page]);

  function open(value: Editor) {
    setSaved("");
    setEditor(value);
  }

  return (
    <>
      <PageHeading heading="Kupon & Campaign" />
      {saved && <Alert variant="success" role="status" dismissible onClose={() => setSaved("")}>{saved}</Alert>}
      {error && <Alert variant="danger">{error.message} <Button size="sm" variant="outline-danger" onClick={() => void mutate()}>Coba lagi</Button></Alert>}
      <Card>
        <Card.Header className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <Nav variant="pills" activeKey={tab} aria-label="Bagian pengaturan kupon">
            <Nav.Item><Nav.Link as="button" type="button" eventKey="coupon" onClick={() => setTab("coupon")}>Kode kupon</Nav.Link></Nav.Item>
            <Nav.Item><Nav.Link as="button" type="button" eventKey="campaign" onClick={() => setTab("campaign")}>Campaign</Nav.Link></Nav.Item>
          </Nav>
          <Button disabled={!data || Boolean(error)} onClick={() => open({ kind: tab })}>
            {tab === "coupon" ? "Tambah kupon" : "Tambah campaign"}
          </Button>
        </Card.Header>
        <Card.Body>
          {tab === "coupon" && (
            <Form.Group className="mb-3" controlId="coupon-search">
              <Form.Label>Cari kode kupon</Form.Label>
              <Form.Control type="search" className="w-auto mw-100" value={search} maxLength={40}
                onChange={event => {
                  setSearch(event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""));
                  setPage(1);
                }} />
            </Form.Group>
          )}
          {!data && !error && <Spinner animation="border" size="sm" role="status"><span className="visually-hidden">Memuat pengaturan</span></Spinner>}
          {data && tab === "coupon" && (
            <>
              <Table responsive hover className="align-middle">
                <thead><tr><th>Kode</th><th>Diskon</th><th>Masa berlaku (WIB)</th><th>Coach</th><th>Campaign</th><th>Status</th><th>Aksi</th></tr></thead>
                <tbody>
                  {data.coupons.map(item => (
                    <tr key={item.id}>
                      <td><strong>{item.code}</strong><div className="small text-muted">{item.max_uses ?? "Tanpa batas"} total · {item.max_uses_per_account} per akun</div></td>
                      <td>{item.discount_percent}%</td>
                      <td className="text-nowrap">{wibDate.format(new Date(item.starts_at))}<br />{wibDate.format(new Date(item.ends_at))}</td>
                      <td>{data.coaches.find(coach => coach.id === item.coach_id)?.name ?? couponScopes[item.coach_scope]}</td>
                      <td>{data.campaigns.find(campaign => campaign.id === item.campaign_id)?.name ?? "—"}</td>
                      <td>{item.active ? "Aktif" : "Nonaktif"}</td>
                      <td>
                        <div className="d-flex gap-2">
                          <Button size="sm" variant="outline-primary" onClick={() => open({ kind: "coupon", item })} aria-label={`Edit kupon ${item.code}`}>Edit</Button>
                          <Button size="sm" variant="outline-danger" onClick={() => { setSaved(""); setCouponToDelete(item); }} aria-label={`Hapus kupon ${item.code}`}>Hapus</Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {data.coupons.length === 0 && <tr><td colSpan={7} className="text-muted">{search ? "Kode kupon tidak ditemukan." : "Belum ada kode kupon."}</td></tr>}
                </tbody>
              </Table>
              {data.pageCount > 1 && <div className="d-flex align-items-center gap-3">
                <Button size="sm" variant="outline-secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Sebelumnya</Button>
                <span>Halaman {page} dari {data.pageCount}</span>
                <Button size="sm" variant="outline-secondary" disabled={page >= data.pageCount} onClick={() => setPage(page + 1)}>Berikutnya</Button>
              </div>}
            </>
          )}
          {data && tab === "campaign" && (
            <Table responsive hover className="align-middle">
              <thead><tr><th>Campaign</th><th>Kuota per coach</th><th>Aksi</th></tr></thead>
              <tbody>
                {data.campaigns.map(item => (
                  <tr key={item.id}>
                    <td>{item.name}</td><td>{item.max_uses_per_coach}</td>
                    <td><Button size="sm" variant="outline-primary" onClick={() => open({ kind: "campaign", item })} aria-label={`Edit campaign ${item.name}`}>Edit</Button></td>
                  </tr>
                ))}
                {data.campaigns.length === 0 && <tr><td colSpan={3} className="text-muted">Belum ada campaign.</td></tr>}
              </tbody>
            </Table>
          )}
        </Card.Body>
      </Card>
      {editor && data && <SettingsEditor editor={editor} settings={data} onClose={() => setEditor(null)}
        onSaved={message => { setEditor(null); setSaved(message); void mutate(); }} />}
      {couponToDelete && <DeleteCouponDialog coupon={couponToDelete} onClose={() => setCouponToDelete(null)}
        onDeleted={() => {
          setSaved(`Kupon ${couponToDelete.code} dihapus.`);
          setCouponToDelete(null);
          void mutate();
        }} />}
    </>
  );
}
