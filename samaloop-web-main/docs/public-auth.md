# Public accounts and JWT sessions

Implemented routes (also available under `/en` and `/id`):

- `/register`, `/login`, `/forgot-password`, `/reset-password`
- `/account` (verified session required)
- `/account-policy` (account-specific privacy notice)
- `/auth/callback` (PKCE code exchange)
- `/auth/confirm` (email token-hash verification, including cross-device links)
- `/api/auth/{register,login,resend,forgot-password,reset-password,logout,session}`

## Database

`supabase/migrations/202611030001_public_accounts.sql` was applied to the connected project.

Public registrations create a linked `user_publik` profile and a `public.users` booking identity with role `user`. The Auth trigger uses database time for policy acknowledgment. RLS and restricted column grants protect profiles, acceptance records, and application roles. Existing records are preserved; legacy profiles remain unlinked. The trigger ignores registrations without `account_kind=public` so existing admin-managed accounts are not unexpectedly provisioned.

Signed-in Xendit booking requests derive `user_id` from a verified session. Public bookings now require a complete authenticated profile; see profile-booking-history.md. The old webhook behavior that created verified accounts with phone-number passwords has been removed.

## JWT session handling

Supabase SSR manages PKCE, signed access tokens, refresh tokens, rotation, and cookie chunking. Tokens are stored in `samaloop-auth` HttpOnly cookies, with SameSite=Lax, path=/, and Secure in production. Tokens are never returned to client JavaScript or logged. Server middleware refreshes sessions; endpoints verify users with `auth.getUser()`. The header revalidates session state on focus and every four minutes while visible. Logout clears the local session. Password reset requests global sign-out.

State-changing auth endpoints require JSON and an exact same-origin Origin header. Return paths are restricted to local application paths. Supabase supplies Auth rate limiting; configure CAPTCHA and additional edge rate limits for the deployment's traffic profile. No marketing subscription is created.

For production behind a reverse proxy, set `AUTH_SITE_ORIGIN=https://samaloop.com` on the web service at runtime. Auth uses this public origin to validate browser requests and build callback URLs and redirects. Use the public origin for each deployment. Local development can leave the variable unset to use the request URL.

The new auth flow uses `@supabase/ssr`. Existing browser Supabase clients used by other features do not receive the HttpOnly auth session; do not use them to authorize public-account actions. Route such actions through a verified server endpoint instead.

## Supabase dashboard configuration

Public settings were verified: email enabled, signup enabled, email confirmation required. SMTP delivery, site URL, allowed redirect URLs, and email templates cannot be read or changed with the connected database tools.

Before public launch:

1. In Authentication → URL Configuration, set Site URL to the canonical HTTPS domain and allow the exact `/auth/callback` URL. Add `http://localhost:3000/auth/callback` for development, or the actual chosen port. Keep production redirects explicit.
2. Keep email confirmation enabled. Configure production SMTP with your verified sender/domain and appropriate SPF/DKIM/DMARC. Supabase's default mail service has restrictions and is not a substitute for production delivery configuration.
3. Default Supabase confirmation/recovery templates using `{{ .ConfirmationURL }}` work with the PKCE callback in the browser that initiated signup/recovery. For cross-device links, configure custom templates:

   Confirmation link: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`

   Recovery link: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`

   These fixed links default to Indonesian. Add `&locale=en` for an English template. Disable link tracking on authentication email links. Token-hash links are single-use and should not be prefetched by email scanners; consider an intermediate explicit-confirmation page if your email provider scans links.
4. In Supabase Auth settings, set the minimum password length to 8 characters and leave character-type requirements unset. Password managers and paste are supported.
5. Verify real confirmation and recovery delivery using an address you control. No real email was sent during automated QA.

Suggested confirmation copy:

**Subject:** Konfirmasikan Email Akun Samaloop Anda

Terima kasih telah mendaftar di Samaloop. Konfirmasikan alamat email Anda untuk mengaktifkan akun dan mulai menemukan coach yang sesuai. Jika Anda tidak membuat akun ini, abaikan email ini.

**Button:** Konfirmasikan Email

Suggested recovery copy:

**Subject:** Atur Ulang Kata Sandi Samaloop

Kami menerima permintaan untuk mengatur ulang kata sandi akun Anda. Gunakan tautan berikut untuk membuat kata sandi baru. Jika Anda tidak mengajukan permintaan ini, abaikan email ini.

**Button:** Atur Ulang Kata Sandi

## Policy scope

Registration separately requires Terms acceptance, Privacy Notice acknowledgment, and an age-18 declaration. This implements the existing privacy policy's adult-only requirement. The account notice describes data collection, essential cookies, Supabase/email providers, optional profile data, and the existing privacy-contact process. It does not claim worldwide legal compliance. The company must confirm retention schedules, international transfer arrangements, and applicable legal obligations before launch. Existing analytics/cookie behavior is outside this authentication change. Booking-table access rules were subsequently secured in the profile/history migration; see profile-booking-history.md.

## Verification

- `npx tsc --noEmit`
- `npm run lint` (existing warnings in CoachingModal, CoachForm, and Search)
- `npm run build`
- Database transaction tests: provisioning, role protection, own-profile update, cross-user denial, immutable policy fields, anonymous denial; all fixtures rolled back.
- `node scripts/auth/check-settings.cjs`: reads public Auth configuration, prints no secrets.
- `node scripts/auth/browser-check.cjs`: headless Chrome checks at 390px, 768px, and 1440px, no horizontal overflow, password visibility and mismatch validation; local screenshots. Requires Google Chrome on macOS.
- `node scripts/auth/smoke-test.cjs`: synthetic `.invalid` accounts, local endpoint/session and generated confirmation/recovery-link tests, deletes accounts in `finally`, sends no emails. Requires server environment and a server-side service-role key. Never use a real person's email for fixtures.

For isolated production QA alongside a dev server:

```sh
NEXT_BUILD_DIR=.next-auth-qa npm run build
NEXT_BUILD_DIR=.next-auth-qa npm run start -- --port 3100
```

Test runner defaults to `http://localhost:3100`; override with `AUTH_TEST_ORIGIN` when necessary.

## Cloudflare Turnstile rollout

1. Create a Managed Turnstile widget for the public website's production hostnames.
   Use [Cloudflare test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) for local testing.
2. Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` at web build time and
   `TURNSTILE_SECRET_KEY` on the web server, then rebuild and deploy. With these
   keys the web API validates tokens via Siteverify before login (including coach
   login), signup, confirmation resend, password recovery, and coach registration.
   Coach code delivery through Resend also requires verification.
3. Test the Indonesian and English forms, including requesting a fresh token for
   resend. Verify missing, invalid, expired, and already-used tokens are rejected.
   Use a controlled inbox to check confirmation, recovery, and coach code delivery.
4. For protection on direct Supabase Auth requests, coordinate rollout across
   every client of the project. The local web and admin dashboard configurations
   currently reference the same Supabase project, and the admin login needs
   CAPTCHA support before enabling the project-wide setting. In the coordinated
   rollout, enable Turnstile in Supabase Auth Bot and Abuse Protection with the
   matching secret and deploy the web with `TURNSTILE_SUPABASE_AUTH=true`.
   Supabase then validates the Auth tokens, including confirmation resend.
   Keep the web server secret configured for coach code delivery. Test admin
   login and requests to Supabase Auth without a token before closing the rollout.
   Until this step, protection covers requests handled by the web API.
