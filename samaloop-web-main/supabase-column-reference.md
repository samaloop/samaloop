# Supabase column reference

Read-only inspection of the connected database. Includes 665 columns across application tables, managed tables, partitions and views. PostgreSQL system catalogs are excluded. Meanings below are inferred from names unless a database comment is supplied. No row contents or secrets were read.

Types: uuid = identifier; text/varchar = string; jsonb = structured JSON; timestamptz = timestamp with timezone; timestamp = timestamp without timezone; numeric = decimal; bigint/integer = whole number; boolean = true/false; [] = array. Nullable means SQL NULL is allowed. A default supplies an omitted value on insert; it does not imply automatic updates.

## auth.audit_log_entries

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| instance_id | uuid | Yes | — | — |
| id | uuid | No | — | — |
| payload | json | Yes | — | — |
| created_at | timestamp with time zone | Yes | — | — |
| ip_address | character varying(64) | No | ''::character varying | — |

## auth.custom_oauth_providers

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| provider_type | text | No | — | — |
| identifier | text | No | — | — |
| name | text | No | — | — |
| client_id | text | No | — | — |
| client_secret | text | No | — | — |
| acceptable_client_ids | text[] | No | '{}'::text[] | — |
| scopes | text[] | No | '{}'::text[] | — |
| pkce_enabled | boolean | No | true | — |
| attribute_mapping | jsonb | No | '{}'::jsonb | — |
| authorization_params | jsonb | No | '{}'::jsonb | — |
| enabled | boolean | No | true | — |
| email_optional | boolean | No | false | — |
| issuer | text | Yes | — | — |
| discovery_url | text | Yes | — | — |
| skip_nonce_check | boolean | No | false | — |
| cached_discovery | jsonb | Yes | — | — |
| discovery_cached_at | timestamp with time zone | Yes | — | — |
| authorization_url | text | Yes | — | — |
| token_url | text | Yes | — | — |
| userinfo_url | text | Yes | — | — |
| jwks_uri | text | Yes | — | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |
| custom_claims_allowlist | text[] | No | '{}'::text[] | — |

## auth.flow_state

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| user_id | uuid | Yes | — | — |
| auth_code | text | Yes | — | — |
| code_challenge_method | auth.code_challenge_method | Yes | — | — |
| code_challenge | text | Yes | — | — |
| provider_type | text | No | — | — |
| provider_access_token | text | Yes | — | — |
| provider_refresh_token | text | Yes | — | — |
| created_at | timestamp with time zone | Yes | — | — |
| updated_at | timestamp with time zone | Yes | — | — |
| authentication_method | text | No | — | — |
| auth_code_issued_at | timestamp with time zone | Yes | — | — |
| invite_token | text | Yes | — | — |
| referrer | text | Yes | — | — |
| oauth_client_state_id | uuid | Yes | — | — |
| linking_target_id | uuid | Yes | — | — |
| email_optional | boolean | No | false | — |

## auth.identities

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| provider_id | text | No | — | — |
| user_id | uuid | No | — | — |
| identity_data | jsonb | No | — | — |
| provider | text | No | — | — |
| last_sign_in_at | timestamp with time zone | Yes | — | — |
| created_at | timestamp with time zone | Yes | — | — |
| updated_at | timestamp with time zone | Yes | — | — |
| email | text | Yes | lower((identity_data ->> 'email'::text)) | Auth: Email is a generated column that references the optional email property in the identity_data |
| id | uuid | No | gen_random_uuid() | — |

## auth.instances

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| uuid | uuid | Yes | — | — |
| raw_base_config | text | Yes | — | — |
| created_at | timestamp with time zone | Yes | — | — |
| updated_at | timestamp with time zone | Yes | — | — |

## auth.mfa_amr_claims

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| session_id | uuid | No | — | — |
| created_at | timestamp with time zone | No | — | — |
| updated_at | timestamp with time zone | No | — | — |
| authentication_method | text | No | — | — |
| id | uuid | No | — | — |

## auth.mfa_challenges

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| factor_id | uuid | No | — | — |
| created_at | timestamp with time zone | No | — | — |
| verified_at | timestamp with time zone | Yes | — | — |
| ip_address | inet | No | — | — |
| otp_code | text | Yes | — | — |
| web_authn_session_data | jsonb | Yes | — | — |

## auth.mfa_factors

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| user_id | uuid | No | — | — |
| friendly_name | text | Yes | — | — |
| factor_type | auth.factor_type | No | — | — |
| status | auth.factor_status | No | — | — |
| created_at | timestamp with time zone | No | — | — |
| updated_at | timestamp with time zone | No | — | — |
| secret | text | Yes | — | — |
| phone | text | Yes | — | — |
| last_challenged_at | timestamp with time zone | Yes | — | — |
| web_authn_credential | jsonb | Yes | — | — |
| web_authn_aaguid | uuid | Yes | — | — |
| last_webauthn_challenge_data | jsonb | Yes | — | Stores the latest WebAuthn challenge data including attestation/assertion for customer verification |

## auth.mfa_recovery_code_sets

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| user_id | uuid | No | — | — |
| mfa_factor_id | uuid | No | — | — |
| failed_verification_count | integer | No | 0 | — |
| verification_locked_until | timestamp with time zone | Yes | — | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |

## auth.mfa_recovery_codes

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| mfa_recovery_code_set_id | uuid | No | — | — |
| code_hash | text | No | — | — |
| consumed_at | timestamp with time zone | Yes | — | — |
| created_at | timestamp with time zone | No | now() | — |

## auth.oauth_authorizations

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| authorization_id | text | No | — | — |
| client_id | uuid | No | — | — |
| user_id | uuid | Yes | — | — |
| redirect_uri | text | No | — | — |
| scope | text | No | — | — |
| state | text | Yes | — | — |
| resource | text | Yes | — | — |
| code_challenge | text | Yes | — | — |
| code_challenge_method | auth.code_challenge_method | Yes | — | — |
| response_type | auth.oauth_response_type | No | 'code'::auth.oauth_response_type | — |
| status | auth.oauth_authorization_status | No | 'pending'::auth.oauth_authorization_status | — |
| authorization_code | text | Yes | — | — |
| created_at | timestamp with time zone | No | now() | — |
| expires_at | timestamp with time zone | No | (now() + '00:03:00'::interval) | — |
| approved_at | timestamp with time zone | Yes | — | — |
| nonce | text | Yes | — | — |

## auth.oauth_client_states

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| provider_type | text | No | — | — |
| code_verifier | text | Yes | — | — |
| created_at | timestamp with time zone | No | — | — |

## auth.oauth_clients

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| client_secret_hash | text | Yes | — | — |
| registration_type | auth.oauth_registration_type | No | — | — |
| redirect_uris | text | No | — | — |
| grant_types | text | No | — | — |
| client_name | text | Yes | — | — |
| client_uri | text | Yes | — | — |
| logo_uri | text | Yes | — | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |
| deleted_at | timestamp with time zone | Yes | — | — |
| client_type | auth.oauth_client_type | No | 'confidential'::auth.oauth_client_type | — |
| token_endpoint_auth_method | text | No | — | — |

## auth.oauth_consents

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| user_id | uuid | No | — | — |
| client_id | uuid | No | — | — |
| scopes | text | No | — | — |
| granted_at | timestamp with time zone | No | now() | — |
| revoked_at | timestamp with time zone | Yes | — | — |

## auth.one_time_tokens

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| user_id | uuid | No | — | — |
| token_type | auth.one_time_token_type | No | — | — |
| token_hash | text | No | — | — |
| relates_to | text | No | — | — |
| created_at | timestamp without time zone | No | now() | — |
| updated_at | timestamp without time zone | No | now() | — |
| expires_at | timestamp with time zone | Yes | — | — |

## auth.refresh_tokens

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| instance_id | uuid | Yes | — | — |
| id | bigint | No | nextval('auth.refresh_tokens_id_seq'::regclass) | — |
| token | character varying(255) | Yes | — | — |
| user_id | character varying(255) | Yes | — | — |
| revoked | boolean | Yes | — | — |
| created_at | timestamp with time zone | Yes | — | — |
| updated_at | timestamp with time zone | Yes | — | — |
| parent | character varying(255) | Yes | — | — |
| session_id | uuid | Yes | — | — |

## auth.saml_providers

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| sso_provider_id | uuid | No | — | — |
| entity_id | text | No | — | — |
| metadata_xml | text | No | — | — |
| metadata_url | text | Yes | — | — |
| attribute_mapping | jsonb | Yes | — | — |
| created_at | timestamp with time zone | Yes | — | — |
| updated_at | timestamp with time zone | Yes | — | — |
| name_id_format | text | Yes | — | — |

## auth.saml_relay_states

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| sso_provider_id | uuid | No | — | — |
| request_id | text | No | — | — |
| for_email | text | Yes | — | — |
| redirect_to | text | Yes | — | — |
| created_at | timestamp with time zone | Yes | — | — |
| updated_at | timestamp with time zone | Yes | — | — |
| flow_state_id | uuid | Yes | — | — |

## auth.schema_migrations

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| version | character varying(255) | No | — | — |

## auth.scim_tokens

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| sso_provider_id | uuid | No | — | — |
| token_hash | text | No | — | — |
| prefix | text | No | — | — |
| created_at | timestamp with time zone | No | now() | — |
| expires_at | timestamp with time zone | Yes | — | — |
| revoked_at | timestamp with time zone | Yes | — | — |
| last_used_at | timestamp with time zone | Yes | — | — |

## auth.scim_users

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| sso_provider_id | uuid | No | — | — |
| user_id | uuid | Yes | — | — |
| resource | jsonb | No | — | — |
| user_name | text | No | lower((resource ->> 'userName'::text)) | — |
| external_id | text | Yes | (resource ->> 'externalId'::text) | — |
| active | boolean | No | COALESCE(((resource ->> 'active'::text))::boolean, true) | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |
| deleted_at | timestamp with time zone | Yes | — | — |

## auth.sessions

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| user_id | uuid | No | — | — |
| created_at | timestamp with time zone | Yes | — | — |
| updated_at | timestamp with time zone | Yes | — | — |
| factor_id | uuid | Yes | — | — |
| aal | auth.aal_level | Yes | — | — |
| not_after | timestamp with time zone | Yes | — | Auth: Not after is a nullable column that contains a timestamp after which the session should be regarded as expired. |
| refreshed_at | timestamp without time zone | Yes | — | — |
| user_agent | text | Yes | — | — |
| ip | inet | Yes | — | — |
| tag | text | Yes | — | — |
| oauth_client_id | uuid | Yes | — | — |
| refresh_token_hmac_key | text | Yes | — | Holds a HMAC-SHA256 key used to sign refresh tokens for this session. |
| refresh_token_counter | bigint | Yes | — | Holds the ID (counter) of the last issued refresh token. |
| scopes | text | Yes | — | — |

## auth.sso_domains

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| sso_provider_id | uuid | No | — | — |
| domain | text | No | — | — |
| created_at | timestamp with time zone | Yes | — | — |
| updated_at | timestamp with time zone | Yes | — | — |

## auth.sso_providers

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | — | — |
| resource_id | text | Yes | — | Auth: Uniquely identifies a SSO provider according to a user-chosen resource ID (case insensitive), useful in infrastructure as code. |
| created_at | timestamp with time zone | Yes | — | — |
| updated_at | timestamp with time zone | Yes | — | — |
| disabled | boolean | Yes | — | — |

## auth.users

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| instance_id | uuid | Yes | — | — |
| id | uuid | No | — | — |
| aud | character varying(255) | Yes | — | — |
| role | character varying(255) | Yes | — | — |
| email | character varying(255) | Yes | — | — |
| encrypted_password | character varying(255) | Yes | — | — |
| email_confirmed_at | timestamp with time zone | Yes | — | — |
| invited_at | timestamp with time zone | Yes | — | — |
| confirmation_token | character varying(255) | Yes | — | — |
| confirmation_sent_at | timestamp with time zone | Yes | — | — |
| recovery_token | character varying(255) | Yes | — | — |
| recovery_sent_at | timestamp with time zone | Yes | — | — |
| email_change_token_new | character varying(255) | Yes | — | — |
| email_change | character varying(255) | Yes | — | — |
| email_change_sent_at | timestamp with time zone | Yes | — | — |
| last_sign_in_at | timestamp with time zone | Yes | — | — |
| raw_app_meta_data | jsonb | Yes | — | — |
| raw_user_meta_data | jsonb | Yes | — | — |
| is_super_admin | boolean | Yes | — | — |
| created_at | timestamp with time zone | Yes | — | — |
| updated_at | timestamp with time zone | Yes | — | — |
| phone | text | Yes | NULL::character varying | — |
| phone_confirmed_at | timestamp with time zone | Yes | — | — |
| phone_change | text | Yes | ''::character varying | — |
| phone_change_token | character varying(255) | Yes | ''::character varying | — |
| phone_change_sent_at | timestamp with time zone | Yes | — | — |
| confirmed_at | timestamp with time zone | Yes | LEAST(email_confirmed_at, phone_confirmed_at) | — |
| email_change_token_current | character varying(255) | Yes | ''::character varying | — |
| email_change_confirm_status | smallint | Yes | 0 | — |
| banned_until | timestamp with time zone | Yes | — | — |
| reauthentication_token | character varying(255) | Yes | ''::character varying | — |
| reauthentication_sent_at | timestamp with time zone | Yes | — | — |
| is_sso_user | boolean | No | false | Auth: Set this column to true when the account comes from SSO. These accounts can have duplicate emails. |
| deleted_at | timestamp with time zone | Yes | — | — |
| is_anonymous | boolean | No | false | — |

## auth.webauthn_challenges

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| user_id | uuid | Yes | — | — |
| challenge_type | text | No | — | — |
| session_data | jsonb | No | — | — |
| created_at | timestamp with time zone | No | now() | — |
| expires_at | timestamp with time zone | No | — | — |

## auth.webauthn_credentials

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| user_id | uuid | No | — | — |
| credential_id | bytea | No | — | — |
| public_key | bytea | No | — | — |
| attestation_type | text | No | ''::text | — |
| aaguid | uuid | Yes | — | — |
| sign_count | bigint | No | 0 | — |
| transports | jsonb | No | '[]'::jsonb | — |
| backup_eligible | boolean | No | false | — |
| backed_up | boolean | No | false | — |
| friendly_name | text | No | ''::text | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |
| last_used_at | timestamp with time zone | Yes | — | — |

## extensions.pg_stat_statements

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| userid | oid | Yes | — | — |
| dbid | oid | Yes | — | — |
| toplevel | boolean | Yes | — | — |
| queryid | bigint | Yes | — | — |
| query | text | Yes | — | — |
| plans | bigint | Yes | — | — |
| total_plan_time | double precision | Yes | — | — |
| min_plan_time | double precision | Yes | — | — |
| max_plan_time | double precision | Yes | — | — |
| mean_plan_time | double precision | Yes | — | — |
| stddev_plan_time | double precision | Yes | — | — |
| calls | bigint | Yes | — | — |
| total_exec_time | double precision | Yes | — | — |
| min_exec_time | double precision | Yes | — | — |
| max_exec_time | double precision | Yes | — | — |
| mean_exec_time | double precision | Yes | — | — |
| stddev_exec_time | double precision | Yes | — | — |
| rows | bigint | Yes | — | — |
| shared_blks_hit | bigint | Yes | — | — |
| shared_blks_read | bigint | Yes | — | — |
| shared_blks_dirtied | bigint | Yes | — | — |
| shared_blks_written | bigint | Yes | — | — |
| local_blks_hit | bigint | Yes | — | — |
| local_blks_read | bigint | Yes | — | — |
| local_blks_dirtied | bigint | Yes | — | — |
| local_blks_written | bigint | Yes | — | — |
| temp_blks_read | bigint | Yes | — | — |
| temp_blks_written | bigint | Yes | — | — |
| shared_blk_read_time | double precision | Yes | — | — |
| shared_blk_write_time | double precision | Yes | — | — |
| local_blk_read_time | double precision | Yes | — | — |
| local_blk_write_time | double precision | Yes | — | — |
| temp_blk_read_time | double precision | Yes | — | — |
| temp_blk_write_time | double precision | Yes | — | — |
| wal_records | bigint | Yes | — | — |
| wal_fpi | bigint | Yes | — | — |
| wal_bytes | numeric | Yes | — | — |
| jit_functions | bigint | Yes | — | — |
| jit_generation_time | double precision | Yes | — | — |
| jit_inlining_count | bigint | Yes | — | — |
| jit_inlining_time | double precision | Yes | — | — |
| jit_optimization_count | bigint | Yes | — | — |
| jit_optimization_time | double precision | Yes | — | — |
| jit_emission_count | bigint | Yes | — | — |
| jit_emission_time | double precision | Yes | — | — |
| jit_deform_count | bigint | Yes | — | — |
| jit_deform_time | double precision | Yes | — | — |
| stats_since | timestamp with time zone | Yes | — | — |
| minmax_stats_since | timestamp with time zone | Yes | — | — |

## extensions.pg_stat_statements_info

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| dealloc | bigint | Yes | — | — |
| stats_reset | timestamp with time zone | Yes | — | — |

## public.ages

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | character varying | No | — | — |
| name | jsonb | Yes | — | — |
| created_at | timestamp with time zone | Yes | now() | — |
| updated_at | timestamp with time zone | Yes | now() | — |

## public.client_types

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | character varying | No | — | — |
| name | jsonb | No | — | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |

## public.clients

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | character varying | No | — | — |
| name | jsonb | No | — | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |

## public.coaching_registrations

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| coach_id | uuid | Yes | — | — |
| name | character varying | Yes | — | — |
| email | character varying | Yes | — | — |
| phone_number | character varying | Yes | — | — |
| domicile | character varying | Yes | — | — |
| position | character varying | Yes | — | — |
| organization | character varying | Yes | — | — |
| created_at | timestamp with time zone | No | now() | — |
| coaching_goal | text | Yes | — | — |
| focus_areas | text[] | Yes | — | — |
| expected_result | text | Yes | — | — |
| language_preference | text | Yes | — | — |
| gender_preference | text | Yes | — | — |
| industry_preference | text | Yes | — | — |
| session_format | text | Yes | — | — |
| session_frequency | text | Yes | — | — |
| readiness_to_start | text | Yes | — | — |
| ethics_agreement | boolean | Yes | false | — |
| consistency_agreement | boolean | Yes | false | — |
| user_id | uuid | Yes | — | — |
| payment_status | text | Yes | 'PENDING'::text | — |

## public.coaching_sessions

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| registration_id | uuid | Yes | — | — |
| user_id | uuid | Yes | — | — |
| coach_id | uuid | Yes | — | — |
| payment_id | uuid | Yes | — | — |
| session_date | timestamp with time zone | Yes | — | — |
| status | text | Yes | 'SCHEDULED'::text | — |
| created_at | timestamp with time zone | Yes | now() | — |

## public.company

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | bigint | No | — | — |
| slug | text | No | — | — |
| name | text | No | — | — |
| logo | text | Yes | — | — |
| button_text | text | Yes | — | — |
| button_link | text | Yes | — | — |

## public.credentials

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| name | character varying | No | — | — |
| abbreviation | character varying | Yes | — | — |
| type | character varying | Yes | — | — |
| logo | character varying | Yes | — | — |
| created_at | timestamp with time zone | Yes | now() | — |
| updated_at | timestamp with time zone | Yes | now() | — |

## public.department

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | bigint | No | — | — |
| name | text | No | — | — |

## public.genders

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | character varying | No | — | — |
| name | jsonb | Yes | — | — |
| created_at | timestamp with time zone | Yes | now() | — |
| updated_at | timestamp with time zone | Yes | now() | — |

## public.hours

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | character varying | No | — | — |
| name | jsonb | No | — | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |

## public.info

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | character varying | No | — | — |
| data | jsonb | Yes | — | — |
| image | character varying | Yes | — | — |
| created_at | timestamp with time zone | Yes | now() | — |
| updated_at | timestamp with time zone | Yes | now() | — |

## public.leads

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | bigint | No | — | — |
| email | character varying | Yes | — | — |
| phone | character varying | Yes | — | — |
| created_at | timestamp with time zone | No | now() | — |
| source | text | Yes | — | — |
| coach_id | character varying | Yes | — | — |
| coach_name | character varying | Yes | — | — |
| name | character varying | Yes | — | — |

## public.methods

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | character varying | No | — | — |
| name | jsonb | No | — | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |

## public.payments

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| registration_id | uuid | Yes | — | — |
| xendit_id | text | Yes | — | — |
| external_id | text | Yes | — | — |
| amount | numeric(12,2) | No | — | — |
| status | text | Yes | 'PENDING'::text | — |
| payment_method | text | Yes | — | — |
| payment_link | text | Yes | — | — |
| paid_at | timestamp with time zone | Yes | — | — |
| created_at | timestamp with time zone | Yes | now() | — |
| user_id | uuid | Yes | — | — |

## public.prices

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | character varying | No | — | — |
| name | jsonb | No | — | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |

## public.profile_client_types

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| profile | uuid | No | — | — |
| client_type | character varying | Yes | — | — |
| created_at | timestamp with time zone | Yes | now() | — |

## public.profile_methods

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| profile | uuid | No | — | — |
| method | character varying | Yes | — | — |
| created_at | timestamp with time zone | Yes | now() | — |

## public.profile_other_credentials

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| profile | uuid | Yes | — | — |
| credential | uuid | Yes | — | — |
| created_at | timestamp with time zone | Yes | now() | — |

## public.profile_prices

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| profile | uuid | No | — | — |
| price | character varying | Yes | — | — |
| created_at | timestamp with time zone | Yes | now() | — |

## public.profile_specialities

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| profile | uuid | Yes | — | — |
| speciality | character varying | Yes | — | — |
| created_at | timestamp with time zone | Yes | now() | — |

## public.profiles

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| slug | character varying | No | — | — |
| name | character varying | Yes | — | — |
| credential | uuid | Yes | — | — |
| photo | character varying | Yes | — | — |
| profession | character varying | Yes | — | — |
| description | jsonb | Yes | — | — |
| method_info | jsonb | Yes | — | — |
| awards | text | Yes | — | — |
| hour | character varying | Yes | — | — |
| year | character varying | Yes | — | — |
| client | character varying | Yes | — | — |
| price | character varying | Yes | — | — |
| contact | jsonb | Yes | — | — |
| gender | character varying | Yes | — | — |
| age | character varying | Yes | — | — |
| created_at | timestamp with time zone | Yes | now() | — |
| updated_at | timestamp with time zone | Yes | now() | — |
| status | character varying | Yes | 'inactive'::character varying | — |
| awards_en | text | Yes | — | — |
| professions | jsonb | Yes | — | — |
| consultation_fee | numeric | Yes | '150000'::numeric | — |
| department | bigint | Yes | — | — |
| company | bigint | Yes | — | — |

## public.reviews

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| review_id | integer | No | nextval('reviews_review_id_seq'::regclass) | — |
| user_id | uuid | No | — | — |
| profile_id | uuid | No | — | — |
| description | text | Yes | — | — |
| score | integer | Yes | — | — |
| timestamp | timestamp without time zone | Yes | CURRENT_TIMESTAMP | — |

## public.specialities

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | character varying | No | — | — |
| name | jsonb | No | — | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |

## public.specialities_mobile

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| speciality | character varying | Yes | — | — |
| created_at | timestamp with time zone | Yes | now() | — |

## public.user_publik

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | integer | No | nextval('user_publik_id_seq'::regclass) | — |
| nama_lengkap | character varying(255) | No | — | — |
| nomor_telpon | character varying(20) | Yes | — | — |
| jenis_kelamin | character varying(20) | Yes | — | — |
| alamat_domisili | text | Yes | — | — |
| peran_saat_ini | character varying(100) | Yes | — | — |
| organisasi_perusahaan | character varying(255) | Yes | — | — |

## public.users

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| uid | uuid | No | — | — |
| name | character varying | Yes | — | — |
| email | character varying | Yes | — | — |
| created_at | timestamp with time zone | Yes | now() | — |
| updated_at | timestamp with time zone | Yes | now() | — |
| role | character varying | Yes | 'user'::character varying | Current roles: 'admin', 'coach', 'user' |

## public.years

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | character varying | No | — | — |
| name | jsonb | No | — | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |

## realtime.messages

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| topic | text | No | — | — |
| extension | text | No | — | — |
| payload | jsonb | Yes | — | — |
| event | text | Yes | — | — |
| private | boolean | Yes | false | — |
| updated_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| inserted_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| id | uuid | No | gen_random_uuid() | — |
| binary_payload | bytea | Yes | — | — |
| skip_broadcast | boolean | No | false | — |

## realtime.messages_2026_03_25

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| topic | text | No | — | — |
| extension | text | No | — | — |
| payload | jsonb | Yes | — | — |
| event | text | Yes | — | — |
| private | boolean | Yes | false | — |
| updated_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| inserted_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| id | uuid | No | gen_random_uuid() | — |
| binary_payload | bytea | Yes | — | — |
| skip_broadcast | boolean | No | false | — |

## realtime.messages_2026_03_26

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| topic | text | No | — | — |
| extension | text | No | — | — |
| payload | jsonb | Yes | — | — |
| event | text | Yes | — | — |
| private | boolean | Yes | false | — |
| updated_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| inserted_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| id | uuid | No | gen_random_uuid() | — |
| binary_payload | bytea | Yes | — | — |
| skip_broadcast | boolean | No | false | — |

## realtime.messages_2026_03_27

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| topic | text | No | — | — |
| extension | text | No | — | — |
| payload | jsonb | Yes | — | — |
| event | text | Yes | — | — |
| private | boolean | Yes | false | — |
| updated_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| inserted_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| id | uuid | No | gen_random_uuid() | — |
| binary_payload | bytea | Yes | — | — |
| skip_broadcast | boolean | No | false | — |

## realtime.messages_2026_03_28

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| topic | text | No | — | — |
| extension | text | No | — | — |
| payload | jsonb | Yes | — | — |
| event | text | Yes | — | — |
| private | boolean | Yes | false | — |
| updated_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| inserted_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| id | uuid | No | gen_random_uuid() | — |
| binary_payload | bytea | Yes | — | — |
| skip_broadcast | boolean | No | false | — |

## realtime.messages_2026_03_29

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| topic | text | No | — | — |
| extension | text | No | — | — |
| payload | jsonb | Yes | — | — |
| event | text | Yes | — | — |
| private | boolean | Yes | false | — |
| updated_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| inserted_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| id | uuid | No | gen_random_uuid() | — |
| binary_payload | bytea | Yes | — | — |
| skip_broadcast | boolean | No | false | — |

## realtime.messages_2026_03_30

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| topic | text | No | — | — |
| extension | text | No | — | — |
| payload | jsonb | Yes | — | — |
| event | text | Yes | — | — |
| private | boolean | Yes | false | — |
| updated_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| inserted_at | timestamp without time zone | No | timezone('utc'::text, clock_timestamp()) | — |
| id | uuid | No | gen_random_uuid() | — |
| binary_payload | bytea | Yes | — | — |
| skip_broadcast | boolean | No | false | — |

## realtime.schema_migrations

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| version | bigint | No | — | — |
| inserted_at | timestamp(0) without time zone | Yes | — | — |

## realtime.subscription

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | bigint | No | — | — |
| subscription_id | uuid | No | — | — |
| entity | regclass | No | — | — |
| filters | realtime.user_defined_filter[] | No | '{}'::realtime.user_defined_filter[] | — |
| claims | jsonb | No | — | — |
| claims_role | regrole | No | realtime.to_regrole((claims ->> 'role'::text)) | — |
| created_at | timestamp without time zone | No | timezone('utc'::text, now()) | — |
| action_filter | text | Yes | '*'::text | — |
| selected_columns | text[] | Yes | — | — |

## storage.buckets

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | text | No | — | — |
| name | text | No | — | — |
| owner | uuid | Yes | — | Field is deprecated, use owner_id instead |
| created_at | timestamp with time zone | Yes | now() | — |
| updated_at | timestamp with time zone | Yes | now() | — |
| public | boolean | Yes | false | — |
| avif_autodetection | boolean | Yes | false | — |
| file_size_limit | bigint | Yes | — | — |
| allowed_mime_types | text[] | Yes | — | — |
| owner_id | text | Yes | — | — |
| type | storage.buckettype | No | 'STANDARD'::storage.buckettype | — |
| versioning_status | text | No | 'DISABLED'::text | — |
| lifecycle_configuration | jsonb | Yes | — | — |
| lifecycle_configuration_generation | uuid | Yes | — | — |

## storage.buckets_analytics

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| name | text | No | — | — |
| type | storage.buckettype | No | 'ANALYTICS'::storage.buckettype | — |
| format | text | No | 'ICEBERG'::text | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |
| id | uuid | No | gen_random_uuid() | — |
| deleted_at | timestamp with time zone | Yes | — | — |

## storage.buckets_vectors

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | text | No | — | — |
| type | storage.buckettype | No | 'VECTOR'::storage.buckettype | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |

## storage.migrations

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | integer | No | — | — |
| name | character varying(100) | No | — | — |
| hash | character varying(40) | No | — | — |
| executed_at | timestamp without time zone | Yes | CURRENT_TIMESTAMP | — |

## storage.objects

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| bucket_id | text | Yes | — | — |
| name | text | Yes | — | — |
| owner | uuid | Yes | — | Field is deprecated, use owner_id instead |
| created_at | timestamp with time zone | Yes | now() | — |
| updated_at | timestamp with time zone | Yes | now() | — |
| last_accessed_at | timestamp with time zone | Yes | now() | — |
| metadata | jsonb | Yes | — | — |
| path_tokens | text[] | Yes | string_to_array(name, '/'::text) | — |
| version | text | Yes | — | — |
| owner_id | text | Yes | — | — |
| user_metadata | jsonb | Yes | — | — |
| archived_at | timestamp with time zone | Yes | — | — |
| is_delete_marker | boolean | No | false | — |
| is_versioned | boolean | No | false | — |

## storage.s3_multipart_uploads

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | text | No | — | — |
| in_progress_size | bigint | No | 0 | — |
| upload_signature | text | No | — | — |
| bucket_id | text | No | — | — |
| key | text | No | — | — |
| version | text | No | — | — |
| owner_id | text | Yes | — | — |
| created_at | timestamp with time zone | No | now() | — |
| user_metadata | jsonb | Yes | — | — |
| metadata | jsonb | Yes | — | — |

## storage.s3_multipart_uploads_parts

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| upload_id | text | No | — | — |
| size | bigint | No | 0 | — |
| part_number | integer | No | — | — |
| bucket_id | text | No | — | — |
| key | text | No | — | — |
| etag | text | No | — | — |
| owner_id | text | Yes | — | — |
| version | text | No | — | — |
| created_at | timestamp with time zone | No | now() | — |

## storage.vector_indexes

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | text | No | gen_random_uuid() | — |
| name | text | No | — | — |
| bucket_id | text | No | — | — |
| data_type | text | No | — | — |
| dimension | integer | No | — | — |
| distance_metric | text | No | — | — |
| metadata_configuration | jsonb | Yes | — | — |
| created_at | timestamp with time zone | No | now() | — |
| updated_at | timestamp with time zone | No | now() | — |

## vault.decrypted_secrets

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | Yes | — | — |
| name | text | Yes | — | — |
| description | text | Yes | — | — |
| secret | text | Yes | — | — |
| decrypted_secret | text | Yes | — | — |
| key_id | uuid | Yes | — | — |
| nonce | bytea | Yes | — | — |
| created_at | timestamp with time zone | Yes | — | — |
| updated_at | timestamp with time zone | Yes | — | — |

## vault.secrets

| Column | PostgreSQL type | Nullable | Default | Database comment |
|---|---|---|---|---|
| id | uuid | No | gen_random_uuid() | — |
| name | text | Yes | — | — |
| description | text | No | ''::text | — |
| secret | text | No | — | — |
| key_id | uuid | Yes | — | — |
| nonce | bytea | Yes | vault._crypto_aead_det_noncegen() | — |
| created_at | timestamp with time zone | No | CURRENT_TIMESTAMP | — |
| updated_at | timestamp with time zone | No | CURRENT_TIMESTAMP | — |

