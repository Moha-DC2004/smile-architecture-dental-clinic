-- Run this SQL once in your Supabase Dashboard -> SQL Editor
-- Project: Smile Architect Dental Clinic

CREATE TABLE IF NOT EXISTS public.appointments (
  id BIGSERIAL PRIMARY KEY,
  booking_code TEXT NOT NULL UNIQUE,
  service_name TEXT NOT NULL,
  staff_name TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  appointment_date DATE NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  price_inr INTEGER,
  status TEXT NOT NULL DEFAULT 'pending',
  notes TEXT NOT NULL DEFAULT '',
  cancellation_reason TEXT NOT NULL DEFAULT '',
  rescheduled_from TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appointments_date
  ON public.appointments (appointment_date);

CREATE INDEX IF NOT EXISTS idx_appointments_status
  ON public.appointments (status);

-- Enable Row Level Security so patient contact data is NEVER publicly readable
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

-- Allow the booking form (publishable/anon key) to INSERT new appointment rows only
DROP POLICY IF EXISTS "Allow booking inserts" ON public.appointments;
CREATE POLICY "Allow booking inserts"
  ON public.appointments
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Ensure the publishable/anon key can insert rows and increment the ID sequence
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT INSERT ON public.appointments TO anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.appointments_id_seq TO anon, authenticated;

-- Note: SELECT / UPDATE / DELETE are intentionally blocked for anon/publishable keys.
-- View rows directly in Supabase Dashboard -> Table Editor, or add your
-- SUPABASE_SERVICE_ROLE_KEY in server secrets so the backend can sync status changes,
-- cancellations, and reschedules securely.
