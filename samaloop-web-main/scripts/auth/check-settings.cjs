// Reports public Auth settings only. Never prints keys or tokens.
require('@next/env').loadEnvConfig(process.cwd());
(async () => {
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY },
  });
  if (!response.ok) throw new Error(`Auth settings returned HTTP ${response.status}`);
  const settings = await response.json();
  console.log(JSON.stringify({
    emailEnabled: settings.external?.email,
    signupEnabled: !settings.disable_signup,
    emailConfirmationRequired: settings.mailer_autoconfirm === false,
  }, null, 2));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
