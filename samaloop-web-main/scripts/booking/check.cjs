// Synthetic fixtures only; no invoices or emails are created. Cleanup always runs.
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');
require('@next/env').loadEnvConfig(process.cwd());
const base = process.env.AUTH_TEST_ORIGIN || 'http://localhost:3100';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY, {auth:{persistSession:false,autoRefreshToken:false}});
const fixtures = { users:[], registrations:[], coach:null };
const password = randomBytes(24).toString('base64url')+'!Aa9';
const details = {coaching_goal:'Improve leadership through a test session',focus_areas:['Leadership'],expected_result:'A clear next step from this test session',language_preference:'English',session_format:'Online',session_frequency:'Weekly',readiness_to_start:'Immediately',ethics_agreement:true,consistency_agreement:true,terms_conditions:true};
const profile = {nama_lengkap:'Profile QA One',nomor_telpon:'081234567890',jenis_kelamin:'',alamat_domisili:'Jakarta',peran_saat_ini:'',organisasi_perusahaan:''};
const metadata = {account_kind:'public',full_name:profile.nama_lengkap,terms_accepted:true,adult_confirmed:true,terms_version:'2026-11-03',privacy_notice_version:'2026-11-03'};
function must(result,label){if(result.error) throw new Error(`${label}: ${result.error.message}`);return result.data;}
function browser(){const jar=new Map();return {jar,async call(path,body,method='POST',origin=base){const response=await fetch(base+path,{method:body===undefined?'GET':method,headers:{Cookie:[...jar].map(([key,value])=>`${key}=${value}`).join('; '),Origin:origin,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});for(const cookie of response.headers.getSetCookie()){const [pair]=cookie.split(';');const i=pair.indexOf('=');if(pair.slice(i+1))jar.set(pair.slice(0,i),pair.slice(i+1));else jar.delete(pair.slice(0,i));}return response;}};}
(async()=>{
 const guest=browser();assert.equal((await guest.call('/api/coach_registration',{})).status,401);
 const credential=must(await admin.from('credentials').select('id').limit(1),'Credential lookup')[0];
 const coach=must(await admin.from('profiles').insert({name:'Temporary QA Coach',slug:`qa-coach-${randomUUID()}`,status:'active',profession:'Professional Coach',credential:credential?.id,consultation_fee:150000}).select('id,slug').single(),'Coach fixture');fixtures.coach=coach.id;
 const actors=[];
 for(let index=0;index<2;index++){
   const email=`profile-qa-${randomUUID()}@samaloop-test.invalid`;
   const user=must(await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:metadata}),'User fixture').user;fixtures.users.push(user.id);
   const session=browser();assert.equal((await session.call('/api/auth/login',{email,password})).status,200);
   const sdk=createClient(url,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});must(await sdk.auth.signInWithPassword({email,password}),'Actor sign in');
   actors.push({user,session,sdk});
 }
 const [first,second]=actors;
 let response=await first.session.call('/api/account/profile');assert.equal(response.status,200);assert.deepEqual((await response.json()).missing,['nomor_telpon','alamat_domisili']);
 response=await first.session.call('/api/coach_registration',{...details,coach_id:coach.id});assert.equal(response.status,409);assert.equal((await response.json()).error,'PROFILE_INCOMPLETE');
 response=await first.session.call('/api/account/profile',profile,'PATCH','https://attacker.invalid');assert.equal(response.status,403);
 for(const [index,actor] of actors.entries()){
   response=await actor.session.call('/api/account/profile',{...profile,nama_lengkap:index?'Profile QA Two':profile.nama_lengkap,auth_user_id:actors[1-index].user.id},'PATCH');assert.equal(response.status,200);assert.equal((await response.json()).profile.nomor_telpon,'+6281234567890');
   const bookingId=must(await actor.sdk.rpc('create_public_booking',{p_coach:coach.id,p_details:{...details,name:'Forged Name',email:'attacker@samaloop-test.invalid',user_id:actors[1-index].user.id,created_at:'2000-01-01'}}),'Booking RPC');fixtures.registrations.push(bookingId);
 }
 const own=must(await first.sdk.from('coaching_registrations').select('id,name,email,phone_number,created_at'),'Owner registrations');assert.equal(own.length,1);assert.equal(own[0].name,profile.nama_lengkap);assert.equal(own[0].email,first.user.email);assert.equal(own[0].phone_number,'+6281234567890');assert.ok(Date.parse(own[0].created_at)>Date.now()-120000);
 const anon=createClient(url,anonKey,{auth:{persistSession:false}});assert.ok((await anon.from('coaching_registrations').select('id')).error);
 const paymentIds=[];
 for(const registrationId of fixtures.registrations){
   const registration=must(await admin.from('coaching_registrations').select('user_id').eq('id',registrationId).single(),'Registration identity');
   const payment=must(await admin.from('payments').insert({registration_id:registrationId,user_id:registration.user_id,amount:150000,status:'PENDING',xendit_id:`qa-${randomUUID()}`}).select('id').single(),'Payment fixture');paymentIds.push(payment.id);
   must(await admin.from('payments').update({status:'PAID',paid_at:new Date().toISOString()}).eq('id',payment.id),'Mark paid');
   must(await admin.from('payments').update({status:'PAID'}).eq('id',payment.id),'Replay paid');
 }
 const sessions=must(await admin.from('coaching_sessions').select('id,registration_id,status').in('registration_id',fixtures.registrations),'Sessions');assert.equal(sessions.length,2);assert.ok(sessions.every(session=>session.status==='WAITING_SCHEDULE'));
 const firstSession=sessions.find(session=>session.registration_id===fixtures.registrations[0]);const secondSession=sessions.find(session=>session.registration_id===fixtures.registrations[1]);
 for(const actor of actors){assert.equal(must(await actor.sdk.from('payments').select('id'),'Payment isolation').length,1);assert.equal(must(await actor.sdk.from('coaching_sessions').select('id'),'Session isolation').length,1);}
 response=await first.session.call('/api/account/booking/'+fixtures.registrations[1]);assert.equal(response.status,404);
 assert.ok((await first.sdk.from('coaching_sessions').update({status:'CANCELLED'}).eq('id',firstSession.id)).error);
 assert.ok((await first.sdk.from('payments').update({status:'PAID'}).eq('id',paymentIds[0])).error);
 response=await first.session.call('/api/account/complete',{sessionId:secondSession.id,score:5,review:'A helpful test coaching session.',confirmed:true});assert.equal(response.status,400);
 response=await first.session.call('/api/account/complete',{sessionId:firstSession.id,score:0,review:'A helpful test coaching session.',confirmed:true});assert.equal(response.status,400);
 must(await admin.from('coaching_sessions').update({session_date:new Date(Date.now()+86400000).toISOString()}).eq('id',firstSession.id),'Future schedule');
 response=await first.session.call('/api/account/complete',{sessionId:firstSession.id,score:5,review:'A helpful test coaching session.',confirmed:true});assert.equal(response.status,400);assert.equal((await response.json()).error,'SESSION_NOT_STARTED');
 must(await admin.from('coaching_sessions').update({session_date:null}).eq('id',firstSession.id),'Clear schedule');
 const completion={sessionId:firstSession.id,score:5,review:'A helpful test coaching session.',confirmed:true};
 assert.equal((await first.session.call('/api/account/complete',completion)).status,200);assert.equal((await first.session.call('/api/account/complete',completion)).status,200);
 assert.equal(must(await admin.from('reviews').select('review_id').eq('session_id',firstSession.id),'Review idempotency').length,1);
 assert.ok((await anon.from('reviews').select('user_id')).error, 'Public reviews exposed reviewer identity');
 assert.ok(must(await anon.from('reviews').select('description,score').eq('session_id',firstSession.id),'Public review fields').length === 1);
 assert.equal(must(await admin.from('coaching_sessions').select('status').eq('id',firstSession.id).single(),'Completed status').status,'COMPLETED');
 must(await admin.from('coaching_sessions').update({status:'CANCELLED',cancellation_reason:'Cancelled after a synthetic WhatsApp discussion.'}).eq('id',secondSession.id),'Admin cancellation');
 const cancelled=must(await admin.from('coaching_sessions').select('cancelled_at').eq('id',secondSession.id).single(),'Cancelled timestamp');assert.ok(cancelled.cancelled_at);
 assert.equal((await second.session.call('/api/account/complete',{...completion,sessionId:secondSession.id})).status,400);
 response=await first.session.call('/api/account/history');assert.equal(response.status,200);const history=await response.json();assert.equal(history.bookings.length,1);assert.equal(history.bookings[0].coaching_sessions[0].reviews[0].score,5);
 assert.equal((await first.session.call('/api/account/profile',{...profile,nama_lengkap:'Changed After Booking'},'PATCH')).status,200);
 assert.equal(must(await first.sdk.from('coaching_registrations').select('name').eq('id',fixtures.registrations[0]).single(),'Snapshot').name,profile.nama_lengkap);
 console.log('PASS: profile editing, phone normalization, mandatory profile gate, CSRF, server snapshots, booking timestamp, cross-user isolation, payment-to-session trigger, replay safety, atomic review/completion, cancellation, and history joins.');
 if(process.env.PROFILE_BROWSER_QA==='1'){
   for(const status of ['WAITING_SCHEDULE','CANCELLED']){
     const registrationId=must(await first.sdk.rpc('create_public_booking',{p_coach:coach.id,p_details:details}),'Visual booking');fixtures.registrations.push(registrationId);
     const registration=must(await admin.from('coaching_registrations').select('user_id').eq('id',registrationId).single(),'Visual owner');
     must(await admin.from('payments').insert({registration_id:registrationId,user_id:registration.user_id,amount:150000,status:'PAID',xendit_id:`qa-${randomUUID()}`}), 'Visual payment');
     if(status==='CANCELLED')must(await admin.from('coaching_sessions').update({status,cancellation_reason:'Cancelled after discussion with admin.'}).eq('registration_id',registrationId),'Visual cancellation');
   }
   const { run }=require('./visual.cjs');await run({base,cookies:[...first.session.jar],coachSlug:coach.slug});
 }
})().catch(error=>{console.error('Booking QA failed:',error.message);process.exitCode=1;}).finally(async()=>{
 const clean=async(query,label)=>{const result=await query;if(result.error){console.error(`Cleanup failed: ${label}`);process.exitCode=1;}};
 if(fixtures.registrations.length){const result=await admin.from('coaching_sessions').select('id').in('registration_id',fixtures.registrations);const ids=(result.data||[]).map(value=>value.id);if(ids.length)await clean(admin.from('reviews').delete().in('session_id',ids),'reviews');await clean(admin.from('coaching_sessions').delete().in('registration_id',fixtures.registrations),'sessions');await clean(admin.from('payments').delete().in('registration_id',fixtures.registrations),'payments');await clean(admin.from('coaching_registrations').delete().in('id',fixtures.registrations),'registrations');}
 if(fixtures.coach)await clean(admin.from('profiles').delete().eq('id',fixtures.coach),'coach');
 for(const id of fixtures.users){const result=await admin.auth.admin.deleteUser(id);if(result.error){console.error('User cleanup failed');process.exitCode=1;}}
 console.log('Temporary booking fixtures removed. No invoices or emails were sent.');
});
