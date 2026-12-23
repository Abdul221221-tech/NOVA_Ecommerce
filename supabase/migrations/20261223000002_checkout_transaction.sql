-- Service-only atomic checkout: one order per store, no partial order or cart deletion.
CREATE OR REPLACE FUNCTION public.create_checkout_orders(
  p_customer uuid, p_cart uuid, p_group uuid, p_payment text, p_orders jsonb
) RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  o jsonb; i jsonb; new_order uuid; actual record; item_count integer := 0;
BEGIN
  PERFORM 1 FROM public.carts WHERE id = p_cart AND customer_id = p_customer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid cart'; END IF;
  IF jsonb_typeof(p_orders) <> 'array' OR jsonb_array_length(p_orders) = 0 THEN
    RAISE EXCEPTION 'Empty checkout';
  END IF;
  IF (SELECT count(DISTINCT x->>'store_id') FROM jsonb_array_elements(p_orders) x) <> jsonb_array_length(p_orders) THEN
    RAISE EXCEPTION 'Duplicate store';
  END IF;
  FOR o IN SELECT value FROM jsonb_array_elements(p_orders) LOOP
    INSERT INTO public.orders(order_group_id, customer_id, store_id, status, subtotal, shipping, platform_fee, seller_payout, total, shipping_address, stripe_payment_intent_id)
    VALUES(p_group,p_customer,(o->>'store_id')::uuid,'pending',(o->>'subtotal')::numeric,(o->>'shipping')::numeric,(o->>'platform_fee')::numeric,(o->>'seller_payout')::numeric,(o->>'total')::numeric,o->'shipping_address',p_payment)
    RETURNING id INTO new_order;
    FOR i IN SELECT value FROM jsonb_array_elements(o->'items') LOOP
      SELECT ci.id, ci.quantity, v.stock_quantity, coalesce(v.price_override,p.price) AS price, p.gst_rate
        INTO actual
      FROM public.cart_items ci JOIN public.product_variants v ON v.id=ci.product_variant_id
      JOIN public.products p ON p.id=v.product_id JOIN public.stores s ON s.id=p.store_id
      WHERE ci.cart_id=p_cart AND ci.product_variant_id=(i->>'product_variant_id')::uuid
        AND p.store_id=(o->>'store_id')::uuid AND p.status='active' AND s.status='approved'
      FOR UPDATE OF ci, v;
      IF NOT FOUND OR actual.quantity <> (i->>'quantity')::integer OR actual.quantity > actual.stock_quantity
        OR actual.price <> (i->>'price')::numeric OR actual.gst_rate IS DISTINCT FROM (i->>'gst_rate')::numeric THEN
        RAISE EXCEPTION 'Cart item changed';
      END IF;
      INSERT INTO public.order_items(order_id,product_variant_id,quantity,price_at_purchase)
      VALUES(new_order,(i->>'product_variant_id')::uuid,actual.quantity,actual.price);
      DELETE FROM public.cart_items WHERE id=actual.id;
      item_count := item_count + 1;
    END LOOP;
    INSERT INTO public.order_status_history(order_id,status,note,created_by)
    VALUES(new_order,'pending','Order placed',p_customer);
  END LOOP;
  IF item_count=0 OR EXISTS (SELECT 1 FROM public.cart_items WHERE cart_id=p_cart) THEN
    RAISE EXCEPTION 'Cart changed during checkout';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.create_checkout_orders(uuid,uuid,uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_checkout_orders(uuid,uuid,uuid,text,jsonb) TO service_role;
