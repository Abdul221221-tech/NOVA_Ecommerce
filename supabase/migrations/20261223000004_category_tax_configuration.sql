ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS gst_rate numeric(5,2)
  CHECK (gst_rate >= 0 AND gst_rate <= 100);
-- Existing rates remain unchanged until an authorized admin reviews each category.
CREATE OR REPLACE FUNCTION public.apply_category_gst_to_products() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF NEW.gst_rate IS DISTINCT FROM OLD.gst_rate AND NEW.gst_rate IS NOT NULL THEN
    UPDATE public.products SET gst_rate=NEW.gst_rate WHERE category_id=NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER apply_category_gst_to_products AFTER UPDATE OF gst_rate ON public.categories
FOR EACH ROW EXECUTE FUNCTION public.apply_category_gst_to_products();
CREATE OR REPLACE FUNCTION public.set_product_category_gst() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE configured numeric;
BEGIN
  SELECT gst_rate INTO configured FROM public.categories WHERE id=NEW.category_id;
  IF configured IS NOT NULL THEN NEW.gst_rate := configured; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER set_product_category_gst BEFORE INSERT OR UPDATE OF category_id,gst_rate ON public.products
FOR EACH ROW EXECUTE FUNCTION public.set_product_category_gst();

ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'exchanged';
