# Profile and booking history

## User flow

`/account` (and `/en/account`) contains editable Personal Information and Booking History tabs.

- Full name, verified Auth email, phone, and domicile are required for booking. Phone and domicile may be empty while saving an incomplete profile.
- Position, organization, and gender are optional. Indonesian local phone numbers beginning with 0 are normalized to +62. International numbers must include their country code.
- Email is changed separately with Supabase verification; the old verified email stays active until confirmation.
- Profile saves do not change historical registrations. The booking RPC copies a snapshot from the stored profile and verified email, ignoring personal information supplied by a client.
- Booking buttons send guests to login, incomplete accounts to profile completion, and preserve the chosen coach using a safe local return path. `/api/coach_registration` also requires authentication in middleware and in the handler; the database independently verifies email and profile completeness.
- The booking form in `components/CoachingModal.tsx` displays saved personal information read-only, with an Edit Profile link. A protected server endpoint replaces anonymous browser payment-status polling.

## History dates and statuses

Booking date/time is `coaching_registrations.created_at`, recorded on form submission by the database and displayed in Asia/Jakarta (WIB / UTC+7). It is separate from optional `coaching_sessions.session_date`. No duration or schedule is invented.

| Stored session status | Display | Trigger |
| --- | --- | --- |
| `WAITING_SCHEDULE` | Waiting Schedule | A verified payment write marks a payment PAID, SETTLED, or SUCCESS. |
| `COMPLETED` | Completed | Owner confirms the session is finished and submits a valid rating and review. |
| `CANCELLED` | Cancelled | Admin manually changes the session status after WhatsApp discussion. |

Unpaid registrations appear separately as Awaiting Payment, with a Continue Payment link if available. Payment setup errors remain visible in history with support instructions. Status filters apply to the currently paginated history page.

Payment-status writes create one session per registration through `session_after_payment`. A unique registration index prevents duplicates when payment events are retried. Repeated events never reset Completed or Cancelled sessions. The trigger also sets registration payment_status=SUCCESS. Existing legacy payments were not replayed/backfilled automatically.

`complete_public_session` locks the owned session and creates the review and Completed status in one transaction. It validates paid status, rating 1–5, review length 10–2,000, and rejects cancelled sessions. The UI requires an explicit statement that the session finished. If an admin recorded a future session_date, completion is blocked until that time; no assumed duration is added. A unique session-to-review relation prevents duplicate reviews.

## Admin operations in Supabase

Use the Table Editor to locate `coaching_sessions` by `registration_id` (the full reference included in WhatsApp links).

- Add agreed session time to `session_date` when known; keep status WAITING_SCHEDULE until user completion.
- To cancel after discussion, set status to `CANCELLED` and enter `cancellation_reason`. A database trigger records `cancelled_at` automatically.
- Cancellation does not change payment status or issue a refund. Handle refunds separately under the company policy.
- Normal users have no direct insert/update/delete permission on sessions, payments, registrations, or reviews. Their review/completion and booking writes are controlled RPCs; cancellation is admin-only.

## Existing guest bookings

Inspection found 182 legacy registrations without user_id. They are not automatically linked by email. Admin must verify ownership before setting `coaching_registrations.user_id` to the correct `public.users.id` (not `auth.users.id` or `user_publik.id`). The ownership-sync trigger updates related payment/session user IDs.

For a verified legacy paid booking that has no session, admin should create the appropriate session using its registration, user, coach, and paid payment references. Verify the historical state before choosing a status; do not assume that an older paid session is still pending. Existing Completed reviews without a session_id remain unchanged.

## Security and payment integration

The migration `202611030002_profile_booking_history.sql` enables RLS on registrations, payments, sessions, and reviews. Private reads explicitly require ownership through `public.users.uid = auth.uid()`. Reviews expose only the public review fields needed by the anonymous coach-review UI. Profile writes cannot change auth identity, policy records, or privileged roles. Legacy verified accounts can create their own missing profile through the save RPC without inventing historical consent records.

Xendit callbacks require XENDIT_CALLBACK_TOKEN in every environment, match the stored invoice ID and amount, and update only the relevant payment. A guarded write prevents duplicate callback notifications during normal replay. The local environment check found XENDIT_CALLBACK_TOKEN missing. Configure the matching verification token from the Xendit dashboard in local and deployment environments before testing payment confirmation. Do not invent an unrelated token: the received callback header must match it. No live charge or email notification was generated during QA.

The old modal's PayPal option opened a Xendit invoice and had no registration-linked PayPal implementation. It is no longer offered in this booking flow. Existing standalone PayPal endpoints are unchanged and are not used here. The database payment trigger is provider-independent for future integration.

A server-only service role key is needed to store provider payment records after the verified booking RPC. Prefer `SUPABASE_SERVICE_ROLE_KEY`; the pre-existing server environment name is supported for compatibility. Never use that key in a browser.

## Verification

- TypeScript, lint, and isolated production build.
- `PROFILE_BROWSER_QA=1 node scripts/booking/check.cjs`: uses two temporary accounts and synthetic coach/payment records; verifies owner isolation, snapshots, timestamp integrity, profile gates, payment trigger replay safety, atomic completion, review privacy, and admin cancellation. It runs Chrome screenshots at desktop/mobile sizes and checks booking autofill and guest redirect. Requires the local server at http://localhost:3100 and Google Chrome on macOS. All fixtures are removed in finally. No invoices or emails are created.
- Use `NEXT_BUILD_DIR=.next-auth-qa` for build/start to avoid interfering with an existing dev server.

## Kupon konsultasi

Terapkan migration `202612040001_booking_coupons.sql` sebelum deploy web. Migration ini membuat tabel `booking_coupons` untuk pengelolaan lewat Supabase Table Editor dan belum memasukkan kupon apa pun.

- Isi `code` dengan 3–40 karakter huruf kapital, angka, garis bawah, atau tanda hubung. Isi `discount_percent` dengan `100` untuk booking gratis.
- Masukkan `starts_at` dan `ends_at` dengan offset `+07:00` untuk jadwal WIB. Kupon berlaku mulai `starts_at` dan berakhir tepat saat `ends_at`.
- Isi `coach_id` untuk membatasi kupon ke satu coach, atau biarkan kosong untuk semua coach. Isi `max_uses` untuk batas total. `max_uses_per_account` default ke satu. Set `active` ke `false` selama menyiapkan campaign.
- Pemakaian dihitung saat booking tersimpan. Booking berbayar yang belum dilunasi dan booking yang dibatalkan tetap memakai kuota. Harga awal, potongan, harga akhir, dan kode kupon tercatat pada booking.
- Booking Rp0 dicatat sebagai pembayaran internal `COUPON` sebesar nol dan memakai alur sesi yang sama dengan pembayaran Xendit. Samaloop mengirim konfirmasi booking ke klien dan coach.

### Cakupan coach dan kuota campaign

Pengaturan harian tersedia di sidebar dashboard **Kupon & Campaign**. Buat campaign dan kuota per coach di tab **Campaign**, lalu gunakan **Tambah kupon** di tab **Kode kupon**. Untuk membuat beberapa kupon dengan pengaturan yang sama, tempel satu kode per baris. Kupon baru dibuat nonaktif kecuali opsi **Aktifkan kupon** dipilih.

Tombol **Hapus** mengarsipkan kupon setelah konfirmasi. Kode berhenti menerima klaim dan hilang dari daftar dashboard. Riwayat booking, kuota yang sudah terpakai, dan reservasi kode tetap tersimpan. Terapkan migration `202612160003_archive_booking_coupons.sql` sebelum deploy dashboard.

Terapkan migration `202612160002_coupon_coach_rules.sql` setelah migration kupon dan tag coach. Di tabel `booking_coupons`, pilih nilai `coach_scope` sesuai cakupan kupon.

| Nilai | Coach yang dapat menerima kupon |
| --- | --- |
| `all` | Semua coach yang bisa menerima booking |
| `campaign_participants` | Coach dengan tag Campaign Participant aktif |
| `non_participants` | Coach tanpa tag Campaign Participant aktif |

Jika `coach_id` diisi, coach tersebut juga harus memenuhi `coach_scope`. Kupon yang sudah ada otomatis mendapat cakupan `all` dan tetap mengikuti pengaturan `coach_id` sebelumnya.

Untuk campaign 27 sesi gratis, buat satu baris di `booking_coupon_campaigns`, isi nama dan `max_uses_per_coach` dengan angka bulat minimal 1. Misalnya, isi 2 untuk maksimal dua klaim per coach. Isi `campaign_id` dengan ID tersebut pada semua 27 kode, lalu atur `discount_percent` ke 100, `max_uses` ke 1, dan `coach_scope` ke `campaign_participants`. Kosongkan `campaign_id` untuk kupon tanpa kuota campaign.

Kuota coach dihitung dari booking yang tersimpan dengan ID campaign yang sama, termasuk pemakaian kode yang berbeda. Booking yang dibatalkan tetap dihitung sesuai aturan pemakaian kupon.
