-- Apply before deploying code that reads notifications.
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL, title text NOT NULL, message text NOT NULL,
  is_read boolean NOT NULL DEFAULT false, related_id text, icon text, href text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage their own notifications" ON public.notifications;
CREATE POLICY "Read own notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Update own notifications" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Delete own notifications" ON public.notifications FOR DELETE TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.notifications FROM anon, authenticated;
GRANT SELECT, DELETE ON public.notifications TO authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON public.notifications(user_id, created_at DESC);

-- Deny public access to legacy notification rows even when a permissive review policy exists.
CREATE POLICY "Hide legacy notification reviews" ON public.reviews AS RESTRICTIVE
FOR ALL TO anon, authenticated
USING (product_id IS DISTINCT FROM 'bccb05e4-d616-479c-89ba-7f43679eb209'::uuid)
WITH CHECK (product_id IS DISTINCT FROM 'bccb05e4-d616-479c-89ba-7f43679eb209'::uuid);
-- Legacy rows are retained for administrator-led recovery, not exposed or deleted.
