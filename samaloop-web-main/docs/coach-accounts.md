# Coach accounts

Apply [the coach accounts migration](../supabase/migrations/202611240001_coach_accounts.sql), [the email verification migration](../supabase/migrations/202611240002_coach_registration_codes.sql), and [the confirmation trigger migration](../supabase/migrations/202611240003_coach_registration_confirmation.sql) in order, then deploy both the website and the dashboard before opening coach registration. These migrations build on the public-account and booking-history migrations. They use the existing `coachs` photo bucket.

The dashboard APIs require a verified staff session. New staff accounts use the `admin` role. Legacy dashboard users provisioned with the default `user` role can still sign in if they have neither a public member profile nor a matching coach profile email. Confirm staff access on staging before deploying the dashboard, especially for anyone who uses the same email for staff and a coach profile.

## Share the registration page

Admin shares the same `/register-coach` link manually with each coach. Use `/en/register-coach` for the English form. The page is accessible directly and is excluded from site navigation and indexing.

The coach enters the email recorded on their Samaloop profile. If that email matches exactly one unlinked coach profile, Samaloop emails a six-digit verification code using the existing Resend sender. The code expires after 10 minutes, allows five verification attempts, and is consumed when the account is linked. Requests are limited to one per minute and five per hour per profile. A new code replaces the previous one.

The coach enters the code and chooses a password. If a confirmed Samaloop account already exists for that address, they use its existing password or reset it first. Staff accounts require a separate coach identity.

Set `RESEND_API_KEY` for code delivery. `COACH_OTP_SECRET` can be set to a dedicated server-only secret for hashing codes. If omitted, the server uses the configured Supabase service credential. Existing linked coach accounts remain valid after the migration.

## Profile and history

The portal has Edit Profile, Session History, and Reviews tabs under `/coach-account`. Historical paid bookings without a recorded session appear without a session date. Price updates edit the existing price ranges in the profile directory. The consultation fee used for checkout is an administrative setting.

Email changes use the existing Supabase confirmation flow. Keep the website's `/auth/callback` URL allowed in Supabase Auth. Configure and test email delivery and the email-change confirmation template on staging. When Supabase applies the confirmed email change, the database updates the coach profile contact email in the same transaction.
