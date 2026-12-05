-- ==============================================================================
-- Smart Farm Market Link (SIH26132) - Row Level Security & Storage Policies
-- ==============================================================================

-- Helper functions for RLS
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT AS $$
  SELECT role FROM public.users WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT COALESCE((SELECT role = 'admin' FROM public.users WHERE id = auth.uid()), FALSE);
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Enable RLS on all tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farmer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.markets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crop_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transportation_estimates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports_complaints ENABLE ROW LEVEL SECURITY;

-- USERS: Users see/update own row; Admin sees/updates all; block public admin signup
CREATE POLICY "users_select_own_or_admin" ON public.users
  FOR SELECT USING (id = auth.uid() OR public.is_admin());

CREATE POLICY "users_insert_self_non_admin" ON public.users
  FOR INSERT WITH CHECK (id = auth.uid() AND role IN ('farmer', 'buyer'));

CREATE POLICY "users_update_own_or_admin" ON public.users
  FOR UPDATE USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (
    (id = auth.uid() AND role = (SELECT u.role FROM public.users u WHERE u.id = auth.uid()))
    OR public.is_admin()
  );

-- FARMER PROFILES: Authenticated users can view farmer location/name for marketplace; owner/admin can edit
CREATE POLICY "farmer_profiles_select_authenticated" ON public.farmer_profiles
  FOR SELECT USING (auth.role() = 'authenticated' OR public.is_admin());

CREATE POLICY "farmer_profiles_insert_own" ON public.farmer_profiles
  FOR INSERT WITH CHECK (user_id = auth.uid() AND public.current_user_role() = 'farmer');

CREATE POLICY "farmer_profiles_update_own_or_admin" ON public.farmer_profiles
  FOR UPDATE USING (user_id = auth.uid() OR public.is_admin());

-- BUYER PROFILES
CREATE POLICY "buyer_profiles_select_authenticated" ON public.buyer_profiles
  FOR SELECT USING (auth.role() = 'authenticated' OR public.is_admin());

CREATE POLICY "buyer_profiles_insert_own" ON public.buyer_profiles
  FOR INSERT WITH CHECK (user_id = auth.uid() AND public.current_user_role() = 'buyer');

CREATE POLICY "buyer_profiles_update_own_or_admin" ON public.buyer_profiles
  FOR UPDATE USING (user_id = auth.uid() OR public.is_admin());

-- CROPS & MARKETS: Public read, Admin write
CREATE POLICY "crops_public_read" ON public.crops FOR SELECT USING (TRUE);
CREATE POLICY "crops_admin_all" ON public.crops FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "markets_public_read" ON public.markets FOR SELECT USING (TRUE);
CREATE POLICY "markets_admin_all" ON public.markets FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- CROP LISTINGS: Public/authenticated read active listings, farmer owns CRUD, admin manages all
CREATE POLICY "listings_read_active_or_owner" ON public.crop_listings
  FOR SELECT USING (status = 'active' OR farmer_id = auth.uid() OR public.is_admin());

CREATE POLICY "listings_farmer_insert" ON public.crop_listings
  FOR INSERT WITH CHECK (farmer_id = auth.uid() AND public.current_user_role() = 'farmer');

CREATE POLICY "listings_farmer_update_or_admin" ON public.crop_listings
  FOR UPDATE USING (farmer_id = auth.uid() OR public.is_admin());

CREATE POLICY "listings_farmer_delete_or_admin" ON public.crop_listings
  FOR DELETE USING (farmer_id = auth.uid() OR public.is_admin());

-- MARKET PRICES & HISTORY: Verified prices are public; unverified visible to admin/recorder; admin writes
CREATE POLICY "market_prices_read" ON public.market_prices
  FOR SELECT USING (verification_status = 'verified' OR recorded_by = auth.uid() OR public.is_admin());

CREATE POLICY "market_prices_admin_write" ON public.market_prices
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "price_history_read" ON public.price_history
  FOR SELECT USING (verification_status = 'verified' OR public.is_admin());

CREATE POLICY "price_history_admin_write" ON public.price_history
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "price_audit_admin_read" ON public.price_audit_logs
  FOR SELECT USING (public.is_admin());

-- PURCHASE REQUESTS: Visible to involved buyer, farmer, or admin
CREATE POLICY "purchase_requests_select_party" ON public.purchase_requests
  FOR SELECT USING (buyer_id = auth.uid() OR farmer_id = auth.uid() OR public.is_admin());

CREATE POLICY "purchase_requests_buyer_insert" ON public.purchase_requests
  FOR INSERT WITH CHECK (buyer_id = auth.uid() AND public.current_user_role() = 'buyer');

CREATE POLICY "purchase_requests_party_update" ON public.purchase_requests
  FOR UPDATE USING (buyer_id = auth.uid() OR farmer_id = auth.uid() OR public.is_admin());

-- MESSAGES: Visible only to sender, recipient, or admin
CREATE POLICY "messages_select_party" ON public.messages
  FOR SELECT USING (sender_id = auth.uid() OR recipient_id = auth.uid() OR public.is_admin());

CREATE POLICY "messages_insert_sender" ON public.messages
  FOR INSERT WITH CHECK (sender_id = auth.uid());

CREATE POLICY "messages_update_recipient" ON public.messages
  FOR UPDATE USING (recipient_id = auth.uid());

-- PRICE ALERTS: Farmer owns their alerts
CREATE POLICY "price_alerts_farmer_own" ON public.price_alerts
  FOR ALL USING (farmer_id = auth.uid() OR public.is_admin())
  WITH CHECK (farmer_id = auth.uid() AND public.current_user_role() = 'farmer');

-- TRANSPORTATION ESTIMATES: Owner or admin
CREATE POLICY "transport_estimates_own" ON public.transportation_estimates
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "transport_estimates_insert" ON public.transportation_estimates
  FOR INSERT WITH CHECK (user_id = auth.uid() OR user_id IS NULL);

-- REPORTS & COMPLAINTS: Reporter sees own, Admin sees & manages all
CREATE POLICY "reports_select_own_or_admin" ON public.reports_complaints
  FOR SELECT USING (reporter_user_id = auth.uid() OR public.is_admin());

CREATE POLICY "reports_insert_authenticated" ON public.reports_complaints
  FOR INSERT WITH CHECK (reporter_user_id = auth.uid());

CREATE POLICY "reports_admin_update" ON public.reports_complaints
  FOR UPDATE USING (public.is_admin());

-- SUPABASE STORAGE BUCKET: crop-images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'crop-images',
  'crop-images',
  TRUE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "crop_images_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'crop-images');

CREATE POLICY "crop_images_farmer_upload" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'crop-images'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "crop_images_owner_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'crop-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
