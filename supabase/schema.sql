-- CampusFix - Supabase (PostgreSQL) Schema
-- Run this script in your Supabase project's SQL Editor (Dashboard -> SQL Editor -> New query).
-- This script is idempotent and safe to re-run.

-- 1. Sequence for atomic complaint tracking IDs (CF-1005, CF-1006, ...)
CREATE SEQUENCE IF NOT EXISTS public.complaint_id_seq START WITH 1005;

-- 2. Main complaints table matching the existing CampusFix data model
CREATE TABLE IF NOT EXISTS public.complaints (
  id TEXT PRIMARY KEY DEFAULT ('CF-' || nextval('public.complaint_id_seq')::TEXT),
  category TEXT NOT NULL CHECK (
    category IN (
      'Electrical',
      'Plumbing',
      'Cleanliness',
      'Furniture',
      'Laboratory Equipment',
      'Classroom Equipment',
      'Other'
    )
  ),
  department TEXT NOT NULL DEFAULT '',
  building TEXT NOT NULL DEFAULT '',
  room_number TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL CHECK (char_length(trim(description)) >= 1),
  image_data TEXT NOT NULL DEFAULT '',
  image_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Submitted' CHECK (
    status IN ('Submitted', 'In Progress', 'Resolved')
  ),
  priority TEXT CHECK (
    priority IS NULL OR priority IN ('Low', 'Normal', 'High', 'Urgent')
  ),
  priority_status TEXT NOT NULL DEFAULT 'Unassigned' CHECK (
    priority_status IN ('Unassigned', 'Pending Review', 'Approved', 'Overridden', 'Manual')
  ),
  priority_approved_at TIMESTAMPTZ,
  admin_notes TEXT NOT NULL DEFAULT '',
  ai_analysis JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Indexes for fast filtering and sorting
CREATE INDEX IF NOT EXISTS idx_complaints_created_at
  ON public.complaints (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaints_status
  ON public.complaints (status);

CREATE INDEX IF NOT EXISTS idx_complaints_category
  ON public.complaints (category);

-- 4. Automatically update updated_at on every row update
CREATE OR REPLACE FUNCTION public.set_complaints_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_complaints_updated_at ON public.complaints;
CREATE TRIGGER trg_complaints_updated_at
  BEFORE UPDATE ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.set_complaints_updated_at();

-- 5. Security: Enable Row Level Security (RLS) with no public anon policies.
-- All reads/writes go through the Node.js backend using SUPABASE_SERVICE_ROLE_KEY,
-- which is never exposed to the browser.
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;

-- 6. Preserve existing sample complaints (skipped if IDs already exist)
INSERT INTO public.complaints (
  id,
  category,
  department,
  building,
  room_number,
  description,
  image_data,
  image_name,
  status,
  priority,
  priority_status,
  priority_approved_at,
  admin_notes,
  ai_analysis,
  created_at,
  updated_at
) VALUES
(
  'CF-1001',
  'Electrical',
  'Computer Science',
  'Science Block A',
  'Lab 204',
  'Power outlet near the back row of workstations is sparking when plugs are inserted and smells slightly burnt.',
  '',
  '',
  'Submitted',
  NULL,
  'Pending Review',
  NULL,
  '',
  '{"suggestedCategory":"Electrical","summary":"Sparking power outlet with burnt odor in Science Block A, Lab 204.","suggestedPriority":"Urgent","reasoning":"Active electrical sparking and burning odor pose an immediate fire/shock hazard.","isAiSuggestion":true,"analyzedAt":"2026-12-09T09:15:00.000Z"}'::jsonb,
  '2026-12-09T09:15:00.000Z',
  '2026-12-09T09:15:00.000Z'
),
(
  'CF-1002',
  'Plumbing',
  'Student Affairs',
  'Student Center',
  '2nd Floor Washroom',
  'Pipe under the third sink is leaking steadily onto the floor, creating a slippery puddle near the entrance.',
  '',
  '',
  'In Progress',
  'High',
  'Approved',
  '2026-12-08T14:30:00.000Z',
  'Plumber dispatched to replace the P-trap gasket.',
  '{"suggestedCategory":"Plumbing","summary":"Active sink pipe leak causing floor puddle in Student Center 2nd Floor Washroom.","suggestedPriority":"High","reasoning":"Continuous water leak creates a slip hazard and potential water damage.","isAiSuggestion":true,"analyzedAt":"2026-12-08T14:10:00.000Z"}'::jsonb,
  '2026-12-08T14:10:00.000Z',
  '2026-12-08T14:30:00.000Z'
),
(
  'CF-1003',
  'Classroom Equipment',
  'Business Administration',
  'North Lecture Complex',
  'Room 112',
  'Ceiling projector powers on but displays a heavily tinted pink image and flickers every few minutes.',
  '',
  '',
  'Submitted',
  'Normal',
  'Overridden',
  '2026-12-07T11:20:00.000Z',
  'Scheduled HDMI cable and lamp check between afternoon lectures.',
  '{"suggestedCategory":"Classroom Equipment","summary":"Ceiling projector in Room 112 shows pink tint and intermittent flickering.","suggestedPriority":"High","reasoning":"Impacts lecture visibility.","isAiSuggestion":true,"analyzedAt":"2026-12-07T10:45:00.000Z"}'::jsonb,
  '2026-12-07T10:45:00.000Z',
  '2026-12-07T11:20:00.000Z'
),
(
  'CF-1004',
  'Furniture',
  'Central Library',
  'Main Library',
  'Reading Hall 3B',
  'Two study chairs near the east windows have loose backrests and wobble when leaned against.',
  '',
  '',
  'Resolved',
  'Low',
  'Manual',
  '2026-12-05T16:00:00.000Z',
  'Tightened bolts and replaced worn washers on both chairs.',
  NULL,
  '2026-12-05T13:00:00.000Z',
  '2026-12-05T16:00:00.000Z'
)
ON CONFLICT (id) DO NOTHING;

-- 7. Ensure sequence stays ahead of the highest existing CF-XXXX numeric ID
SELECT setval(
  'public.complaint_id_seq',
  GREATEST(
    COALESCE(
      (
        SELECT MAX(substring(id FROM '^CF-(\d+)$')::BIGINT)
        FROM public.complaints
        WHERE id ~ '^CF-\d+$'
      ),
      1004
    ),
    1004
  ),
  true
);
