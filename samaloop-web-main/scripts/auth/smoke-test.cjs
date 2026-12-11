// Uses synthetic .invalid accounts and deletes them in finally. Sends no emails.
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');
require('@next/env').loadEnvConfig(process.cwd());
const origin = process.env.AUTH_TEST_ORIGIN || 'http://localhost:3100';
const cookieJar = new Map();
const ids = [];
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const password = randomBytes(24).toString('base64url') + '!aA9';
const metadata = { account_kind: 'public', full_name: 'Temporary Auth QA', terms_accepted: true, adult_confirmed: true, terms_version: '2026-11-03', privacy_notice_version: '2026-11-03', role: 'admin' };
async function call(path, body, overrides = {}) {
  const headers = { Cookie: [...cookieJar].map(([key,value]) => `${key}=${value}`).join('; '), ...overrides };
  if (body !== undefined) { headers['Content-Type'] = 'application/json'; if (!headers.Origin) headers.Origin = origin; }
  const response = await fetch(origin + path, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  for (const raw of response.headers.getSetCookie()) {
    const [pair] = raw.split(';'); const index = pair.indexOf('=');
    const name = pair.slice(0,index); const value = pair.slice(index+1);
    if (value) cookieJar.set(name,value); else cookieJar.delete(name);
    if (value && name.startsWith('samaloop-auth')) { assert.match(raw,/HttpOnly/i); assert.match(raw,/SameSite=lax/i); assert.match(raw,/Secure/i); }
  }
  return response;
}
(async () => {
  for (const path of ['/login','/register','/forgot-password','/reset-password','/en/login','/en/register','/account-policy']) {
    assert.equal((await call(path)).status,200,`Page failed: ${path}`);
  }
  let response = await call('/account'); assert.equal(response.status,307); assert.match(response.headers.get('location'),/\/login\?next=/);
  response = await call('/api/auth/login',{email:'nobody@samaloop-test.invalid',password},{Origin:'https://attacker.invalid'}); assert.equal(response.status,403);
  response = await call('/api/auth/register',{email:'invalid',password:'short'}); assert.equal(response.status,400);
  response = await call('/api/auth/reset-password',{password,confirmPassword:password}); assert.equal(response.status,401);
  const email = `auth-qa-${randomUUID()}@samaloop-test.invalid`;
  const {data,error} = await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:metadata});
  if(error) throw new Error(`Test user setup failed: ${error.code || error.status}`);
  ids.push(data.user.id);
  response = await call('/api/auth/login',{email,password,next:'//attacker.invalid'}); assert.equal(response.status,200); assert.equal((await response.json()).next,'/search');
  response = await call('/api/auth/session'); assert.equal((await response.json()).user.id,data.user.id);
  response = await call('/account'); assert.equal(response.status,200); assert.match(await response.text(),/Temporary Auth QA/);
  const {data:profile,error:profileError} = await admin.from('user_publik').select('nama_lengkap,terms_version').eq('auth_user_id',data.user.id).single(); assert.equal(profileError,null); assert.equal(profile.terms_version,'2026-11-03');
  const {data:identity} = await admin.from('users').select('role').eq('uid',data.user.id).single(); assert.equal(identity.role,'user');
  // Simulate an expired cached session while preserving the valid refresh token.
  const chunks = [...cookieJar].filter(([key]) => /^samaloop-auth(?:\.\d+)?$/.test(key)).sort(([a],[b])=>a.localeCompare(b));
  const combined = decodeURIComponent(chunks.map(([,value])=>value).join(''));
  assert.ok(combined.startsWith('base64-'));
  const session = JSON.parse(Buffer.from(combined.slice(7),'base64url').toString());
  const previousRefresh = session.refresh_token;
  session.expires_at = Math.floor(Date.now()/1000)-120;
  const encoded = 'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url');
  chunks.forEach(([key])=>cookieJar.delete(key));
  for(let start=0,index=0;start<encoded.length;start+=3000,index++) cookieJar.set(`samaloop-auth.${index}`,encoded.slice(start,start+3000));
  response = await call('/api/auth/session'); assert.equal((await response.json()).user.id,data.user.id);
  const refreshed = [...cookieJar].filter(([key])=>/^samaloop-auth(?:\.\d+)?$/.test(key)).sort(([a],[b])=>a.localeCompare(b)).map(([,value])=>value).join('');
  const refreshedSession = JSON.parse(Buffer.from(decodeURIComponent(refreshed).slice(7),'base64url').toString());
  assert.ok(refreshedSession.refresh_token !== previousRefresh, 'Refresh token was not rotated');
  response = await call('/api/auth/reset-password',{password:password+'Changed',confirmPassword:password+'Changed'}); assert.equal(response.status,200);
  response = await call('/api/auth/session'); assert.equal((await response.json()).user,null);
  response = await call('/api/auth/login',{email,password:password+'Changed'}); assert.equal(response.status,200);
  response = await call('/api/auth/logout',{}); assert.equal(response.status,200);
  response = await call('/api/auth/session'); assert.equal((await response.json()).user,null);
  const unconfirmedEmail = `auth-qa-${randomUUID()}@samaloop-test.invalid`;
  const unconfirmed = await admin.auth.admin.createUser({email:unconfirmedEmail,password,email_confirm:false,user_metadata:metadata});
  if(unconfirmed.error) throw new Error(`Unconfirmed test setup failed: ${unconfirmed.error.code || unconfirmed.error.status}`);
  ids.push(unconfirmed.data.user.id);
  response = await call('/api/auth/login',{email:unconfirmedEmail,password}); assert.equal(response.status,400); assert.equal((await response.json()).error,'email_not_confirmed');
  // Generate email links without sending mail, then exercise the confirmation routes.
  const linkEmail = `auth-qa-${randomUUID()}@samaloop-test.invalid`;
  const confirmation = await admin.auth.admin.generateLink({ type:'signup', email:linkEmail, password, options:{data:metadata} });
  if(confirmation.error) throw new Error(`Confirmation link setup failed: ${confirmation.error.code || confirmation.error.status}`);
  ids.push(confirmation.data.user.id);
  response = await call(`/auth/confirm?token_hash=${encodeURIComponent(confirmation.data.properties.hashed_token)}&type=email&next=${encodeURIComponent('//attacker.invalid')}`);
  assert.equal(response.status,307); assert.equal(new URL(response.headers.get('location')).pathname,'/search');
  response = await call('/api/auth/session'); assert.equal((await response.json()).user.id,confirmation.data.user.id);
  const recovery = await admin.auth.admin.generateLink({type:'recovery',email:linkEmail});
  if(recovery.error) throw new Error(`Recovery link setup failed: ${recovery.error.code || recovery.error.status}`);
  response = await call(`/auth/confirm?token_hash=${encodeURIComponent(recovery.data.properties.hashed_token)}&type=recovery&locale=en`);
  assert.equal(response.status,307); assert.equal(new URL(response.headers.get('location')).pathname,'/en/reset-password');
  response = await call('/api/auth/logout',{}); assert.equal(response.status,200);
  console.log('PASS: pages, protected account, CSRF rejection, validation, JWT login, HttpOnly/Secure cookies, provisioning, role protection, refresh rotation, password reset, logout, unverified login rejection, email confirmation, and recovery links.');
})().catch(error => { console.error('Auth QA failed:',error.message); process.exitCode=1; }).finally(async()=>{
  for(const id of ids){const {error}=await admin.auth.admin.deleteUser(id);if(error){console.error('Test account cleanup failed.');process.exitCode=1;}}
  console.log(`Removed ${ids.length} temporary test accounts. No emails were sent.`);
});
