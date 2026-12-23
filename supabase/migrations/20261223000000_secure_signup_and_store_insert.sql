-- Prevent public signup metadata from granting platform administrator privileges.
-- Existing administrator accounts are not modified.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role, name)
  VALUES (
    NEW.id,
    NEW.email,
    CASE WHEN NEW.raw_user_meta_data->>'role' = 'seller'
      THEN 'seller'::public.user_role
      ELSE 'customer'::public.user_role
    END,
    NEW.raw_user_meta_data->>'name'
  );
  RETURN NEW;
END;
$$;

-- Store owners must not be able to create an already-approved store.
DROP POLICY IF EXISTS "Sellers can create stores" ON public.stores;
CREATE POLICY "Sellers can create stores" ON public.stores
FOR INSERT TO authenticated
WITH CHECK (
  owner_id = auth.uid()
  AND public.get_user_role() = 'seller'::public.user_role
  AND status = 'pending'::public.store_status
);

-- Restrictive policy also applies if other permissive INSERT policies exist.
DROP POLICY IF EXISTS "Non-admin stores must start pending" ON public.stores;
CREATE POLICY "Non-admin stores must start pending" ON public.stores
AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (
  public.is_admin() OR (owner_id = auth.uid() AND status = 'pending'::public.store_status)
);
