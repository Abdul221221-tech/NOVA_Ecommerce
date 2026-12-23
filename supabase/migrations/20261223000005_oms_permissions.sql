-- Existing actions validate ownership and use service_role for request mutations.
-- Prevent direct client writes from bypassing that validation.
REVOKE INSERT, UPDATE, DELETE ON public.cancellation_requests, public.return_requests, public.exchange_requests, public.refunds FROM anon, authenticated;
CREATE POLICY "Admin read cancellations" ON public.cancellation_requests FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Admin read returns" ON public.return_requests FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Admin read exchanges" ON public.exchange_requests FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Admin read refunds" ON public.refunds FOR SELECT TO authenticated USING (public.is_admin());
-- Legacy SECURITY DEFINER cancellation RPCs accept caller-supplied user IDs.
-- They are not called by the current application; do not expose them publicly.
REVOKE EXECUTE ON FUNCTION public.cancel_order_atomic(uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cancel_order_items(uuid,uuid,uuid[],text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_order_atomic(uuid,uuid,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.cancel_order_items(uuid,uuid,uuid[],text,text) TO service_role;
