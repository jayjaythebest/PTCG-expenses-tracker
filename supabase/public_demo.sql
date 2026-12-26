-- ============================================================
-- Retired 2026-12-25.
--
-- This file used to create public.collection_public, a column-filtered
-- view granted SELECT to anon for the read-only demo build. The demo
-- was replaced by /u/<username> (api/u.ts), which reads with the
-- service-role key on the server and returns only the whitelisted
-- fields in api/_lib/publicProfile.ts. Anon is granted nothing.
--
-- Do not bring the view back: it would hand the gallery to anyone
-- holding the anon key, which ships in the production bundle.
-- Already applied in the Supabase project. Safe to re-run.
-- ============================================================

drop view if exists public.collection_public;
