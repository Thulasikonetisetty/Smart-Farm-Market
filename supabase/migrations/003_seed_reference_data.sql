-- ==============================================================================
-- Smart Farm Market Link (SIH26132) - Seed Reference Metadata ONLY
-- NOTE: No synthetic/fake market prices are seeded here. Only crop catalog
-- and geographic APMC / Rythu Bazar directory entries are included.
-- ==============================================================================

INSERT INTO public.crops (name, name_te, category, default_unit, agmarknet_commodity) VALUES
  ('Tomato', 'టమాటా', 'Vegetables', 'quintal', 'Tomato'),
  ('Onion', 'ఉల్లిపాయ', 'Vegetables', 'quintal', 'Onion'),
  ('Paddy (Dhan - Common)', 'వరి (ధాన్యం)', 'Cereals', 'quintal', 'Paddy(Dhan)(Common)'),
  ('Cotton', 'పత్తి', 'Cash Crops', 'quintal', 'Cotton'),
  ('Chilli Red', 'ఎండు మిర్చి', 'Spices', 'quintal', 'Chillies (Red)'),
  ('Turmeric', 'పసుపు', 'Spices', 'quintal', 'Turmeric'),
  ('Maize', 'మొక్కజొన్న', 'Cereals', 'quintal', 'Maize'),
  ('Groundnut', 'వేరుశెనగ', 'Oilseeds', 'quintal', 'Groundnut'),
  ('Bengal Gram (Chana)', 'శనగలు', 'Pulses', 'quintal', 'Bengal Gram(Gram)(Whole)'),
  ('Banana', 'అరటి', 'Fruits', 'quintal', 'Banana')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.markets (name, name_te, market_type, state, district, address, latitude, longitude, supported_crops, agmarknet_market_name) VALUES
  ('Guntur APMC Market Yard', 'గుంటూరు వ్యవసాయ మార్కెట్ యార్డ్', 'APMC', 'Andhra Pradesh', 'Guntur', 'Mirchi Yard Road, Guntur, Andhra Pradesh', 16.2991, 80.4365, ARRAY['Chilli Red', 'Cotton', 'Paddy (Dhan - Common)', 'Turmeric'], 'Guntur'),
  ('Vijayawada Rythu Bazar (Swaraj Maidan)', 'విజయవాడ రైతు బజార్', 'Rythu Bazar', 'Andhra Pradesh', 'NTR (Krishna)', 'MG Road, Vijayawada, Andhra Pradesh', 16.5062, 80.6480, ARRAY['Tomato', 'Onion', 'Banana', 'Paddy (Dhan - Common)'], 'Vijayawada'),
  ('Kurnool Agricultural Market Committee', 'కర్నూలు వ్యవసాయ మార్కెట్ కమిటీ', 'APMC', 'Andhra Pradesh', 'Kurnool', 'Bellary Chowrasta, Kurnool, Andhra Pradesh', 15.8281, 78.0373, ARRAY['Onion', 'Groundnut', 'Cotton', 'Maize'], 'Kurnool'),
  ('Madanapalle Tomato Market', 'మదనపల్లె టమాటా మార్కెట్', 'APMC', 'Andhra Pradesh', 'Annamayya', 'Punganur Road, Madanapalle, Andhra Pradesh', 13.5503, 78.5029, ARRAY['Tomato', 'Groundnut'], 'Madanapalle'),
  ('Warangal Enumamula Market Yard', 'వరంగల్ ఎనుమాముల మార్కెట్ యార్డ్', 'APMC', 'Telangana', 'Warangal', 'Enumamula, Warangal, Telangana', 17.9926, 79.6224, ARRAY['Cotton', 'Chilli Red', 'Turmeric', 'Maize', 'Paddy (Dhan - Common)'], 'Warangal'),
  ('Nizamabad Agricultural Market Yard', 'నిజామాబాద్ వ్యవసాయ మార్కెట్ యార్డ్', 'APMC', 'Telangana', 'Nizamabad', 'Shraddhanand Gunj, Nizamabad, Telangana', 18.6725, 78.0941, ARRAY['Turmeric', 'Maize', 'Paddy (Dhan - Common)', 'Bengal Gram (Chana)'], 'Nizamabad'),
  ('Bowenpally Agricultural Market (Hyderabad)', 'బోయిన్‌పల్లి వ్యవసాయ మార్కెట్', 'Wholesale Mandi', 'Telangana', 'Hyderabad', 'Bowenpally, Secunderabad, Telangana', 17.4682, 78.4812, ARRAY['Tomato', 'Onion', 'Banana', 'Chilli Red'], 'Bowenpally'),
  ('Khammam Agricultural Market', 'ఖమ్మం వ్యవసాయ మార్కెట్', 'APMC', 'Telangana', 'Khammam', 'Wyra Road, Khammam, Telangana', 17.2473, 80.1514, ARRAY['Chilli Red', 'Cotton', 'Paddy (Dhan - Common)'], 'Khammam'),
  ('Kolar APMC Market', 'కోలార్ ఏపీఎంసీ మార్కెట్', 'APMC', 'Karnataka', 'Kolar', 'NH-75, Kolar, Karnataka', 13.1362, 78.1291, ARRAY['Tomato', 'Onion'], 'Kolar'),
  ('Lasalgaon APMC Onion Market', 'లాసల్‌గావ్ ఉల్లిపాయ మార్కెట్', 'APMC', 'Maharashtra', 'Nashik', 'Lasalgaon, Niphad, Nashik, Maharashtra', 20.1456, 74.2367, ARRAY['Onion', 'Maize'], 'Lasalgaon')
ON CONFLICT (name, district, state) DO NOTHING;
