-- ============================================================
-- J Vault — public profile page (/u/<username>)
-- Run in the Supabase SQL Editor AFTER auth_lockdown.sql.
-- Safe to re-run (idempotent).
--
-- THE PRIVACY BOUNDARY IS NOT IN THIS FILE. Nothing here is granted
-- to anon: the public page is served by api/u.ts with the
-- service-role key, and api/_lib/publicProfile.ts picks the fields
-- that leave the server from an explicit whitelist. This file only
-- stores the settings that whitelist reads.
-- ============================================================

-- One row: the account holder's page. The account is shared with
-- another collector (see collection_schema.sql, `owner`), and only
-- PRIMARY_OWNER publishes. Lifting the check is how a second page
-- would start — and that page is the other person's to switch on.
create table if not exists public.collection_profiles (
  owner            text        primary key default 'jay' check (owner = 'jay'),
  enabled          boolean     not null default false,
  username         text        unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name     text        check (char_length(display_name) <= 40),
  bio              text        check (char_length(bio) <= 80),
  avatar_path      text,
  -- Cards for the share-preview collage (OG image), at most 9.
  featured_ids     uuid[]      not null default '{}' check (cardinality(featured_ids) <= 9),
  -- Off by default. show_total_value covers the total AND per-card
  -- market prices: per-card prices alone let anyone add the total up.
  show_total_value boolean     not null default false,
  -- purchase_price per card.
  show_card_cost   boolean     not null default false,
  updated_at       timestamptz not null default now()
);

alter table public.collection_profiles enable row level security;

drop policy if exists "Allowed users manage collection_profiles" on public.collection_profiles;
create policy "Allowed users manage collection_profiles"
  on public.collection_profiles for all to authenticated
  using (public.is_allowed_user())
  with check (public.is_allowed_user());

-- Per-card opt-out. Hidden cards are left out of the grid AND the
-- stats. Default true: the page as a whole is off until enabled.
alter table public.collection_items
  add column if not exists is_public boolean not null default true;

-- ------------------------------------------------------------
-- Avatars: a public-read bucket (the avatar is shown on a public
-- page anyway). Writes are allowed users only. 1 MB cap; the client
-- shrinks the picture to 256px before upload.
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 1048576,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Allowed users upload avatars" on storage.objects;
create policy "Allowed users upload avatars"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and public.is_allowed_user());

drop policy if exists "Allowed users delete avatars" on storage.objects;
create policy "Allowed users delete avatars"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and public.is_allowed_user());

-- ------------------------------------------------------------
-- CHECK IT WORKED
-- ------------------------------------------------------------
-- With the anon key, both must come back empty or denied:
--   curl "$SUPABASE_URL/rest/v1/collection_profiles?select=*" -H "apikey: $ANON_KEY"
--   curl "$SUPABASE_URL/rest/v1/collection_items?select=id"   -H "apikey: $ANON_KEY"
