CREATE POLICY "Admin update support messages" ON public.contact_messages FOR UPDATE TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admin read all promotions" ON public.promotions FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Admin update promotions" ON public.promotions FOR UPDATE TO authenticated
USING (public.is_admin()) WITH CHECK (public.is_admin());
