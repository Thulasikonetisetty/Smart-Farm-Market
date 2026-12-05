-- ==============================================================================
-- Smart Farm Market Link (SIH26132) - Initial PostgreSQL / Supabase Schema
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper trigger for automatic updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Users table (linked 1:1 with Supabase auth.users when using Supabase Auth)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  mobile_number TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('farmer', 'buyer', 'admin')),
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'te')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Farmer profiles
CREATE TABLE IF NOT EXISTS public.farmer_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  state TEXT NOT NULL,
  district TEXT NOT NULL,
  village TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_farmer_profiles_updated_at
  BEFORE UPDATE ON public.farmer_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Buyer profiles
CREATE TABLE IF NOT EXISTS public.buyer_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL,
  state TEXT NOT NULL,
  district TEXT NOT NULL,
  buyer_type TEXT NOT NULL CHECK (
    buyer_type IN ('wholesaler', 'retailer', 'fpo', 'processor', 'exporter', 'commission_agent')
  ),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_buyer_profiles_updated_at
  BEFORE UPDATE ON public.buyer_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Master crops catalog
CREATE TABLE IF NOT EXISTS public.crops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  name_te TEXT,
  category TEXT NOT NULL,
  default_unit TEXT NOT NULL DEFAULT 'quintal',
  agmarknet_commodity TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_crops_updated_at
  BEFORE UPDATE ON public.crops
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Markets (APMC / Rythu Bazar / Wholesale Mandis)
CREATE TABLE IF NOT EXISTS public.markets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  name_te TEXT,
  market_type TEXT NOT NULL DEFAULT 'APMC' CHECK (market_type IN ('APMC', 'Rythu Bazar', 'Wholesale Mandi', 'Private Yard')),
  state TEXT NOT NULL,
  district TEXT NOT NULL,
  address TEXT,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  supported_crops TEXT[] DEFAULT '{}',
  agmarknet_market_name TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (name, district, state)
);

CREATE TRIGGER trg_markets_updated_at
  BEFORE UPDATE ON public.markets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Farmer crop listings
CREATE TABLE IF NOT EXISTS public.crop_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  crop_id UUID REFERENCES public.crops(id) ON DELETE SET NULL,
  crop_name TEXT NOT NULL,
  crop_variety TEXT NOT NULL,
  available_quantity_kg NUMERIC(12, 2) NOT NULL CHECK (available_quantity_kg > 0),
  expected_price_per_quintal NUMERIC(12, 2) NOT NULL CHECK (expected_price_per_quintal > 0),
  harvest_date DATE NOT NULL,
  description TEXT,
  image_urls TEXT[] NOT NULL DEFAULT '{}',
  pickup_state TEXT NOT NULL,
  pickup_district TEXT NOT NULL,
  pickup_village TEXT NOT NULL,
  pickup_location TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'reserved', 'sold', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_crop_listings_farmer ON public.crop_listings(farmer_id);
CREATE INDEX idx_crop_listings_status_crop ON public.crop_listings(status, crop_name);
CREATE INDEX idx_crop_listings_location ON public.crop_listings(pickup_state, pickup_district);

CREATE TRIGGER trg_crop_listings_updated_at
  BEFORE UPDATE ON public.crop_listings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Market prices (strictly provenance-tagged; never invent real prices)
CREATE TABLE IF NOT EXISTS public.market_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id UUID NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  crop_id UUID REFERENCES public.crops(id) ON DELETE SET NULL,
  crop_name TEXT NOT NULL,
  variety TEXT DEFAULT 'FAQ',
  min_price_per_quintal NUMERIC(12, 2) NOT NULL CHECK (min_price_per_quintal >= 0),
  max_price_per_quintal NUMERIC(12, 2) NOT NULL CHECK (max_price_per_quintal >= min_price_per_quintal),
  modal_price_per_quintal NUMERIC(12, 2) NOT NULL CHECK (modal_price_per_quintal >= 0),
  price_date DATE NOT NULL,
  source_type TEXT NOT NULL CHECK (
    source_type IN ('official_api', 'admin_verified', 'manual_unverified', 'illustrative_sample')
  ),
  source_name TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    verification_status IN ('verified', 'pending', 'rejected')
  ),
  recorded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  verified_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_market_prices_lookup ON public.market_prices(crop_name, price_date DESC);
CREATE INDEX idx_market_prices_market ON public.market_prices(market_id, price_date DESC);

CREATE TRIGGER trg_market_prices_updated_at
  BEFORE UPDATE ON public.market_prices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Price history (verified historical time-series for charts & trends)
CREATE TABLE IF NOT EXISTS public.price_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id UUID NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  crop_id UUID REFERENCES public.crops(id) ON DELETE SET NULL,
  crop_name TEXT NOT NULL,
  min_price_per_quintal NUMERIC(12, 2) NOT NULL CHECK (min_price_per_quintal >= 0),
  max_price_per_quintal NUMERIC(12, 2) NOT NULL CHECK (max_price_per_quintal >= min_price_per_quintal),
  modal_price_per_quintal NUMERIC(12, 2) NOT NULL CHECK (modal_price_per_quintal >= 0),
  recorded_date DATE NOT NULL,
  source_type TEXT NOT NULL CHECK (
    source_type IN ('official_api', 'admin_verified', 'manual_unverified', 'illustrative_sample')
  ),
  verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (
    verification_status IN ('verified', 'pending', 'rejected')
  ),
  source_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (market_id, crop_name, recorded_date, source_type)
);

CREATE INDEX idx_price_history_query ON public.price_history(crop_name, market_id, recorded_date);

-- 9. Price audit trail (who created, edited, verified, or rejected price records)
CREATE TABLE IF NOT EXISTS public.price_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market_price_id UUID REFERENCES public.market_prices(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'verified', 'rejected', 'api_synced')),
  previous_data JSONB,
  new_data JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Purchase requests (Buyer -> Farmer)
CREATE TABLE IF NOT EXISTS public.purchase_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.crop_listings(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  farmer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  required_quantity_kg NUMERIC(12, 2) NOT NULL CHECK (required_quantity_kg > 0),
  offered_price_per_quintal NUMERIC(12, 2) NOT NULL CHECK (offered_price_per_quintal > 0),
  buyer_note TEXT,
  farmer_response_note TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_purchase_requests_farmer ON public.purchase_requests(farmer_id, status);
CREATE INDEX idx_purchase_requests_buyer ON public.purchase_requests(buyer_id, status);

CREATE TRIGGER trg_purchase_requests_updated_at
  BEFORE UPDATE ON public.purchase_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. Direct Farmer-Buyer Messages
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  listing_id UUID REFERENCES public.crop_listings(id) ON DELETE SET NULL,
  purchase_request_id UUID REFERENCES public.purchase_requests(id) ON DELETE SET NULL,
  body TEXT NOT NULL CHECK (LENGTH(TRIM(body)) > 0),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_messages_participants ON public.messages(sender_id, recipient_id, created_at);

-- 12. Price alerts (triggered ONLY on verified official/admin price updates)
CREATE TABLE IF NOT EXISTS public.price_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  crop_id UUID REFERENCES public.crops(id) ON DELETE SET NULL,
  crop_name TEXT NOT NULL,
  market_id UUID NOT NULL REFERENCES public.markets(id) ON DELETE CASCADE,
  target_price_per_quintal NUMERIC(12, 2) NOT NULL CHECK (target_price_per_quintal > 0),
  condition TEXT NOT NULL DEFAULT 'gte' CHECK (condition IN ('gte', 'lte')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_triggered_at TIMESTAMPTZ,
  last_triggered_price NUMERIC(12, 2),
  last_triggered_source TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_price_alerts_updated_at
  BEFORE UPDATE ON public.price_alerts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 13. Transportation cost estimates
CREATE TABLE IF NOT EXISTS public.transportation_estimates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  origin_location TEXT NOT NULL,
  market_id UUID REFERENCES public.markets(id) ON DELETE SET NULL,
  destination_market_name TEXT NOT NULL,
  quantity_kg NUMERIC(12, 2) NOT NULL CHECK (quantity_kg > 0),
  vehicle_type TEXT NOT NULL,
  distance_km NUMERIC(10, 2) NOT NULL CHECK (distance_km >= 0),
  rate_per_km NUMERIC(10, 2) NOT NULL CHECK (rate_per_km >= 0),
  loading_unloading_fee NUMERIC(10, 2) NOT NULL DEFAULT 0,
  trips_required INTEGER NOT NULL DEFAULT 1 CHECK (trips_required >= 1),
  estimated_total_cost NUMERIC(12, 2) NOT NULL CHECK (estimated_total_cost >= 0),
  assumptions JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Reports and complaints (for Admin moderation)
CREATE TABLE IF NOT EXISTS public.reports_complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('price_discrepancy', 'buyer_issue', 'farmer_issue', 'technical', 'other')),
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved', 'dismissed')),
  admin_notes TEXT,
  resolved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_reports_complaints_updated_at
  BEFORE UPDATE ON public.reports_complaints
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
