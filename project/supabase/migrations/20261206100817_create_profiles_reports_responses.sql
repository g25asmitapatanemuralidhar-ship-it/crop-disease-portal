/*
# KrishiMitra core tables: profiles, crop reports, expert responses

1. New Tables
- `profiles`: one row per registered user (linked to auth.users).
  - `id` (uuid, primary key, matches auth user id)
  - `full_name` (text), `mobile_number` (text), `role` (farmer | expert | admin, default farmer)
  - `expert_status` (pending | approved, default approved; experts start pending)
  - `created_at`
- `crop_reports`: farmer problem reports.
  - `report_code` (text, unique, auto e.g. KM-2026-001), `user_id` (owner, defaults to auth.uid())
  - farmer/contact/title/crop details, photo reference, symptom description, location, `status`
- `expert_responses`: official answers to reports.
  - `report_id` (references crop_reports), `expert_id` (defaults to auth.uid()), diagnosis/solution fields
- Sequence `crop_report_code_seq` for report numbering.

2. Security
- RLS enabled on all three tables; grants to authenticated only.
- profiles: users read/update only their own row; admins read all profiles.
- crop_reports: owner-scoped; approved experts can SELECT all and UPDATE status.
- expert_responses: approved experts INSERT; owners and experts read.

3. Notes
- `handle_new_user` trigger creates a profile automatically at signup (role from signup metadata).
- Status flow: submitted -> under_review -> answered -> resolved.
*/

CREATE SEQUENCE IF NOT EXISTS public.crop_report_code_seq START 1;

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  mobile_number text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'farmer' CHECK (role IN ('farmer','expert','admin')),
  expert_status text NOT NULL DEFAULT 'approved' CHECK (expert_status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.crop_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_code text NOT NULL UNIQUE DEFAULT ('KM-' || to_char(now(),'YYYY') || '-' || lpad(nextval('public.crop_report_code_seq')::text, 3, '0')),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  farmer_name text NOT NULL DEFAULT '',
  title text NOT NULL,
  crop_name text NOT NULL DEFAULT '',
  crop_variety text NOT NULL DEFAULT '',
  growth_stage text NOT NULL DEFAULT '',
  sowing_date text NOT NULL DEFAULT '',
  affected_area text NOT NULL DEFAULT '',
  photo_url text,
  description text NOT NULL DEFAULT '',
  problem_started text NOT NULL DEFAULT '',
  previous_treatments text NOT NULL DEFAULT '',
  observations text NOT NULL DEFAULT '',
  village text NOT NULL DEFAULT '',
  district text NOT NULL DEFAULT '',
  state text NOT NULL DEFAULT '',
  gps_location text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','under_review','answered','resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.expert_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.crop_reports(id) ON DELETE CASCADE,
  expert_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  expert_name text NOT NULL DEFAULT '',
  diagnosis text NOT NULL DEFAULT '',
  solution text NOT NULL DEFAULT '',
  treatment_guidance text NOT NULL DEFAULT '',
  prevention text NOT NULL DEFAULT '',
  fertilizer_guidance text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crop_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expert_responses ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.crop_reports TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.expert_responses TO authenticated;
GRANT USAGE ON SEQUENCE public.crop_report_code_seq TO authenticated;

DROP POLICY IF EXISTS "users_read_own_profile" ON public.profiles;
CREATE POLICY "users_read_own_profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

DROP POLICY IF EXISTS "users_update_own_profile" ON public.profiles;
CREATE POLICY "users_update_own_profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "farmers_read_own_reports" ON public.crop_reports;
CREATE POLICY "farmers_read_own_reports" ON public.crop_reports FOR SELECT TO authenticated USING (
  auth.uid() = user_id
  OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'expert' AND p.expert_status = 'approved')
);

DROP POLICY IF EXISTS "farmers_insert_own_reports" ON public.crop_reports;
CREATE POLICY "farmers_insert_own_reports" ON public.crop_reports FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "farmers_update_own_reports" ON public.crop_reports;
CREATE POLICY "farmers_update_own_reports" ON public.crop_reports FOR UPDATE TO authenticated USING (
  auth.uid() = user_id
  OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'expert' AND p.expert_status = 'approved')
) WITH CHECK (auth.uid() = user_id OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'expert' AND p.expert_status = 'approved'));

DROP POLICY IF EXISTS "responses_readable_by_owner_and_experts" ON public.expert_responses;
CREATE POLICY "responses_readable_by_owner_and_experts" ON public.expert_responses FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.crop_reports r WHERE r.id = report_id AND r.user_id = auth.uid())
  OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('expert','admin'))
);

DROP POLICY IF EXISTS "approved_experts_insert_responses" ON public.expert_responses;
CREATE POLICY "approved_experts_insert_responses" ON public.expert_responses FOR INSERT TO authenticated WITH CHECK (
  expert_id = auth.uid()
  AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('expert','admin'))
);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, mobile_number, role, expert_status)
  VALUES (
    NEW.id,
    coalesce(NEW.raw_user_meta_data->>'full_name', ''),
    coalesce(NEW.raw_user_meta_data->>'mobile_number', ''),
    coalesce(NEW.raw_user_meta_data->>'role', 'farmer'),
    CASE WHEN coalesce(NEW.raw_user_meta_data->>'role', 'farmer') = 'expert' THEN 'pending' ELSE 'approved' END
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
