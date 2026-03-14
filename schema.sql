-- ============================================================
-- NPIN — National Pharmacy Intelligence Network
-- PostgreSQL Schema (Run in Supabase SQL Editor)
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- 1. GOV USERS
-- ============================================================
CREATE TABLE IF NOT EXISTS gov_users (
  id            UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT UNIQUE NOT NULL,
  department    TEXT DEFAULT 'Ministry of Health & Family Welfare',
  role          TEXT DEFAULT 'analyst' CHECK (role IN ('admin','analyst','inspector')),
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Seed demo gov user
INSERT INTO gov_users (name, email, department, role)
VALUES ('Dr. Meera Singh', 'admin@mohfw.gov.in', 'Ministry of Health & Family Welfare', 'admin')
ON CONFLICT (email) DO NOTHING;

-- ============================================================
-- 2. PHARMACIES
-- ============================================================
CREATE TABLE IF NOT EXISTS pharmacies (
  id            UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name          TEXT NOT NULL,
  owner_name    TEXT,
  license_no    TEXT UNIQUE NOT NULL,
  address       TEXT,
  city          TEXT NOT NULL,
  state         TEXT NOT NULL,
  pincode       TEXT,
  lat           DOUBLE PRECISION NOT NULL,
  lng           DOUBLE PRECISION NOT NULL,
  phone         TEXT,
  email         TEXT UNIQUE,
  is_24h        BOOLEAN DEFAULT FALSE,
  hours         TEXT DEFAULT '9AM–9PM',
  status        TEXT DEFAULT 'active' CHECK (status IN ('active','suspended','flagged','pending')),
  joined_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 3. PHARMACY USERS (Login Credentials)
-- ============================================================
CREATE TABLE IF NOT EXISTS pharmacy_users (
  id            UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  pharmacy_id   UUID REFERENCES pharmacies(id) ON DELETE CASCADE,
  email         TEXT UNIQUE NOT NULL,
  full_name     TEXT,
  role          TEXT DEFAULT 'manager' CHECK (role IN ('owner','manager','staff')),
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 4. CITIZENS
-- ============================================================
CREATE TABLE IF NOT EXISTS citizens (
  id            UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name          TEXT,
  mobile        TEXT UNIQUE,
  email         TEXT UNIQUE,
  city          TEXT,
  state         TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 5. MEDICINES (Master Catalogue)
-- ============================================================
CREATE TABLE IF NOT EXISTS medicines (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name            TEXT NOT NULL,                      -- e.g. "Paracetamol 500mg"
  brand           TEXT,                               -- e.g. "Calpol"
  generic_name    TEXT,                               -- e.g. "Acetaminophen"
  category        TEXT,                               -- e.g. "Analgesic"
  manufacturer    TEXT,
  description     TEXT,
  dosage_info     TEXT,
  side_effects    TEXT,
  warning         TEXT,
  price_mrp       NUMERIC(10,2),
  prescription_req BOOLEAN DEFAULT FALSE,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 5.5. SUPPLIERS (Pharmacy Level)
-- ============================================================
CREATE TABLE IF NOT EXISTS suppliers (
  id            UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  pharmacy_id   UUID REFERENCES pharmacies(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  contact_person TEXT,
  phone         TEXT,
  email         TEXT,
  address       TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 6. INVENTORY (Stock per Pharmacy)
-- ============================================================
CREATE TABLE IF NOT EXISTS inventory (
  id            UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  pharmacy_id   UUID REFERENCES pharmacies(id) ON DELETE CASCADE,
  medicine_id   UUID REFERENCES medicines(id) ON DELETE CASCADE,
  quantity      INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  batch_no      TEXT,
  expiry_date   DATE,
  purchase_price NUMERIC(10,2),
  selling_price NUMERIC(10,2),
  reorder_level INTEGER DEFAULT 20,
  reorder_quantity INTEGER DEFAULT 50,
  supplier_id   UUID REFERENCES suppliers(id) ON DELETE SET NULL,
  last_updated  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (pharmacy_id, medicine_id)
);

-- ============================================================
-- 6.5. REMINDERS (Pharmacy Level)
-- ============================================================
CREATE TABLE IF NOT EXISTS reminders (
  id            UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  pharmacy_id   UUID REFERENCES pharmacies(id) ON DELETE CASCADE,
  patient_id    UUID REFERENCES citizens(id) ON DELETE CASCADE,
  medicine_id   UUID REFERENCES medicines(id) ON DELETE CASCADE,
  last_purchase_date DATE,
  supply_days   INTEGER DEFAULT 30,
  next_refill_date DATE,
  reminder_sent BOOLEAN DEFAULT FALSE,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 7. SALES TRANSACTIONS (Billing Records)
-- ============================================================
CREATE TABLE IF NOT EXISTS sales_transactions (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  pharmacy_id     UUID REFERENCES pharmacies(id) ON DELETE SET NULL,
  medicine_id     UUID REFERENCES medicines(id) ON DELETE SET NULL,
  medicine_name   TEXT,                              -- denormalized for fast queries
  quantity_sold   INTEGER NOT NULL CHECK (quantity_sold > 0),
  selling_price   NUMERIC(10,2),
  total_amount    NUMERIC(10,2),
  customer_age    INTEGER,
  customer_gender TEXT CHECK (customer_gender IN ('M','F','O')),
  prescribed      BOOLEAN DEFAULT FALSE,
  sold_at         TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 8. FRAUD MEDICINE LIST (Maintained by Government)
-- ============================================================
CREATE TABLE IF NOT EXISTS fraud_medicines (
  id            UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  medicine_name TEXT NOT NULL,                      -- match against sales_transactions.medicine_name
  brand         TEXT,
  manufacturer  TEXT,
  reason        TEXT NOT NULL,                      -- why it's flagged
  added_by      UUID REFERENCES gov_users(id) ON DELETE SET NULL,
  added_at      TIMESTAMPTZ DEFAULT NOW(),
  active        BOOLEAN DEFAULT TRUE
);

-- ============================================================
-- 9. FRAUD ALERTS (Auto-generated when match found)
-- ============================================================
CREATE TABLE IF NOT EXISTS fraud_alerts (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  pharmacy_id     UUID REFERENCES pharmacies(id) ON DELETE SET NULL,
  pharmacy_name   TEXT,                             -- denormalized
  medicine_name   TEXT NOT NULL,
  fraud_medicine_id UUID REFERENCES fraud_medicines(id) ON DELETE SET NULL,
  transaction_id  UUID REFERENCES sales_transactions(id) ON DELETE SET NULL,
  quantity_sold   INTEGER,
  detected_at     TIMESTAMPTZ DEFAULT NOW(),
  status          TEXT DEFAULT 'open' CHECK (status IN ('open','investigating','resolved','dismissed')),
  notes           TEXT
);

-- ============================================================
-- SEED: ERNAKULAM PHARMACIES (Kerala Demo Data)
-- ============================================================
INSERT INTO pharmacies (name, owner_name, license_no, address, city, state, pincode, lat, lng, phone, email, is_24h, hours, status)
VALUES
  ('Apollo Pharmacy — MG Road',       'Rajan P K',       'KL-EKM-001', 'MG Road, Near Kaloor Junction, Ernakulam',  'Ernakulam', 'Kerala', '682016', 9.9816, 76.2999, '0484-2345678', 'apollo.mgroad@npin.in',     FALSE, '8AM–10PM',  'active'),
  ('Ananthapuri Medical — Kakkanad',  'Sreeja Mohan',    'KL-EKM-002', 'Near Infopark Gate, Kakkanad, Ernakulam',   'Ernakulam', 'Kerala', '682042', 10.0159, 76.3419, '0484-3456789', 'ananthapuri.knd@npin.in',   FALSE, '8AM–9PM',   'active'),
  ('Jan Aushadhi Kendra — Aluva',     'Pradeep Nair',    'KL-EKM-003', 'Near Aluva Metro, Aluva, Ernakulam',        'Ernakulam', 'Kerala', '683101', 10.1004, 76.3567, '0484-4567890', 'aushadhi.aluva@npin.in',    TRUE,  '24/7',      'active'),
  ('MedPlus — Kalamassery',           'Divya Krishnan',  'KL-EKM-004', 'High Road, Kalamassery, Ernakulam',         'Ernakulam', 'Kerala', '683104', 10.0501, 76.3190, '0484-5678901', 'medplus.kalm@npin.in',      FALSE, '9AM–9PM',   'active'),
  ('Wellness Pharmacy — Vyttila',     'Soman G',         'KL-EKM-005', 'Vyttila Hub, Vyttila, Ernakulam',           'Ernakulam', 'Kerala', '682019', 9.9608,  76.3156, '0484-6789012', 'wellness.vyttila@npin.in',  FALSE, '8AM–10PM',  'active'),
  ('LifeCare Medical — Fort Kochi',   'Thomas Abraham',  'KL-EKM-006', 'Bastian Street, Fort Kochi, Ernakulam',     'Ernakulam', 'Kerala', '682001', 9.9658,  76.2433, '0484-7890123', 'lifecare.kochi@npin.in',    TRUE,  '24/7',      'active')
ON CONFLICT (license_no) DO NOTHING;

-- ============================================================
-- SEED: MEDICINE CATALOGUE (Common medicines)
-- ============================================================
INSERT INTO medicines (name, brand, generic_name, category, manufacturer, dosage_info, side_effects, warning, price_mrp, prescription_req)
VALUES
  ('Paracetamol 500mg',  'Calpol',     'Acetaminophen',       'Analgesic',       'GlaxoSmithKline',   '1 tab every 6–8 hrs',    'Nausea (rare)',         'Do not exceed 4g/day',          18.00,  FALSE),
  ('Paracetamol 650mg',  'Dolo 650',   'Acetaminophen',       'Analgesic',       'Micro Labs',        '1 tab every 6 hrs',      'Rarely serious',        'Avoid alcohol',                 32.00,  FALSE),
  ('Metformin 500mg',    'Glyciphage', 'Metformin HCl',       'Antidiabetic',    'Franco-Indian',     '1 tab twice daily',      'Nausea, diarrhea',      'Not if kidney disease',         28.00,  TRUE),
  ('Cetirizine 10mg',    'Alerid',     'Cetirizine HCl',      'Antihistamine',   'Cipla',             '1 tab once at night',    'Drowsiness, dry mouth', 'Avoid driving',                 12.00,  FALSE),
  ('Azithromycin 500mg', 'Azee',       'Azithromycin',        'Antibiotic',      'Cipla',             '1 tab once daily 3-5d',  'Nausea, diarrhea',      'Complete full course',          55.00,  TRUE),
  ('Amoxicillin 500mg',  'Mox',        'Amoxicillin',         'Antibiotic',      'Ranbaxy',           '1 cap three times daily','Rash, diarrhea',        'Report allergic reactions',     45.00,  TRUE),
  ('Atorvastatin 20mg',  'Tonact',     'Atorvastatin',        'Cardiovascular',  'Torrent Pharma',    '1 tab once daily night',  'Muscle pain',           'Regular liver tests',           62.00,  TRUE),
  ('Oseltamivir 75mg',   'Tamiflu',    'Oseltamivir Phosphate','Antiviral',      'Hetero',            '1 cap twice daily 5d',   'Nausea, vomiting',      'Start within 48hrs of onset',  200.00,  TRUE),
  ('Insulin Glargine',   'Lantus',     'Insulin Glargine',    'Antidiabetic',    'Sanofi',            'As per prescription',     'Hypoglycemia',          'Monitor blood sugar',           750.00,  TRUE),
  ('Amlodipine 5mg',     'Amlip',      'Amlodipine Besylate', 'Cardiovascular',  'Cipla',             '1 tab once daily',       'Ankle swelling',        'Do not stop suddenly',          22.00,  TRUE),
  ('Omeprazole 20mg',    'Omez',       'Omeprazole',          'Gastrointestinal','Dr. Reddy''s',      '1 cap 30min before meal', 'Headache, flatulence',  'Consult for long-term use',     28.00,  FALSE),
  ('Vitamin D3 60000IU', 'Calcirol',   'Cholecalciferol',     'Supplement',      'Cadila Pharma',     '1 sachet weekly',         'Nausea if overdosed',   'Avoid excessive sun+dose',      48.00,  FALSE)
ON CONFLICT DO NOTHING;

-- ============================================================
-- SEED: INITIAL FRAUD MEDICINE LIST (Gov maintained)
-- ============================================================
INSERT INTO fraud_medicines (medicine_name, brand, manufacturer, reason)
VALUES
  ('Fake Paracip 500',  'Paracip',      'Unknown Pharma',          'No valid manufacturing license. Counterfeit batch detected in UP, March 2026.'),
  ('MaxFlu Syrup',      'MaxFlu',       'JK Remedies (Unlicensed)', 'Sub-standard formula, no active ingredient. CDSCO recall order #2026-012.'),
  ('ZeroVax Drops',     'ZeroVax',      'Global Cure Labs',        'Falsely labelled as approved vaccine. Not in pharmacopoeia.'),
  ('QuikCure Tablet',   'QuikCure',     'EasyMed Pvt Ltd',         'Contains undisclosed controlled substance. Seized in Tamil Nadu raids.')
ON CONFLICT DO NOTHING;

-- ============================================================
-- SEED: DEMO PHARMACY USERS (for login demo)
-- ============================================================
-- Note: Real auth handled via Supabase Auth. These are profile records.
-- For demo login (pharmacy portal uses email match in this table)
INSERT INTO pharmacy_users (pharmacy_id, email, full_name, role)
SELECT p.id, 'rx001@medplus.in', 'MedPlus Manager Kakkanad', 'manager'
FROM pharmacies p WHERE p.license_no = 'KL-EKM-002'
ON CONFLICT (email) DO NOTHING;

-- ============================================================
-- SEED: INVENTORY for Ernakulam Pharmacies (Sample)
-- ============================================================
-- Apollo MG Road
WITH ph AS (SELECT id FROM pharmacies WHERE license_no='KL-EKM-001'),
     m1 AS (SELECT id FROM medicines WHERE name='Paracetamol 500mg'),
     m2 AS (SELECT id FROM medicines WHERE name='Cetirizine 10mg'),
     m3 AS (SELECT id FROM medicines WHERE name='Azithromycin 500mg'),
     m4 AS (SELECT id FROM medicines WHERE name='Omeprazole 20mg')
INSERT INTO inventory (pharmacy_id, medicine_id, quantity, selling_price)
SELECT ph.id, m1.id, 480, 18.00 FROM ph, m1 UNION ALL
SELECT ph.id, m2.id, 320, 12.00 FROM ph, m2 UNION ALL
SELECT ph.id, m3.id,  85, 60.00 FROM ph, m3 UNION ALL
SELECT ph.id, m4.id, 200, 30.00 FROM ph, m4
ON CONFLICT (pharmacy_id, medicine_id) DO UPDATE SET quantity = EXCLUDED.quantity;

-- Ananthapuri Kakkanad
WITH ph AS (SELECT id FROM pharmacies WHERE license_no='KL-EKM-002'),
     m1 AS (SELECT id FROM medicines WHERE name='Metformin 500mg'),
     m2 AS (SELECT id FROM medicines WHERE name='Atorvastatin 20mg'),
     m3 AS (SELECT id FROM medicines WHERE name='Paracetamol 650mg'),
     m4 AS (SELECT id FROM medicines WHERE name='Amlodipine 5mg')
INSERT INTO inventory (pharmacy_id, medicine_id, quantity, selling_price)
SELECT ph.id, m1.id, 290, 30.00 FROM ph, m1 UNION ALL
SELECT ph.id, m2.id, 150, 65.00 FROM ph, m2 UNION ALL
SELECT ph.id, m3.id, 420, 34.00 FROM ph, m3 UNION ALL
SELECT ph.id, m4.id,  80, 24.00 FROM ph, m4
ON CONFLICT (pharmacy_id, medicine_id) DO UPDATE SET quantity = EXCLUDED.quantity;

-- Jan Aushadhi Aluva
WITH ph AS (SELECT id FROM pharmacies WHERE license_no='KL-EKM-003'),
     m1 AS (SELECT id FROM medicines WHERE name='Paracetamol 500mg'),
     m2 AS (SELECT id FROM medicines WHERE name='Oseltamivir 75mg'),
     m3 AS (SELECT id FROM medicines WHERE name='Vitamin D3 60000IU')
INSERT INTO inventory (pharmacy_id, medicine_id, quantity, selling_price)
SELECT ph.id, m1.id,  45, 18.00 FROM ph, m1 UNION ALL
SELECT ph.id, m2.id, 120, 210.00 FROM ph, m2 UNION ALL
SELECT ph.id, m3.id, 300,  50.00 FROM ph, m3
ON CONFLICT (pharmacy_id, medicine_id) DO UPDATE SET quantity = EXCLUDED.quantity;

-- MedPlus Kalamassery
WITH ph AS (SELECT id FROM pharmacies WHERE license_no='KL-EKM-004'),
     m1 AS (SELECT id FROM medicines WHERE name='Cetirizine 10mg'),
     m2 AS (SELECT id FROM medicines WHERE name='Amoxicillin 500mg'),
     m3 AS (SELECT id FROM medicines WHERE name='Metformin 500mg')
INSERT INTO inventory (pharmacy_id, medicine_id, quantity, selling_price)
SELECT ph.id, m1.id, 620, 12.00 FROM ph, m1 UNION ALL
SELECT ph.id, m2.id,  60, 50.00 FROM ph, m2 UNION ALL
SELECT ph.id, m3.id,   0, 30.00 FROM ph, m3
ON CONFLICT (pharmacy_id, medicine_id) DO UPDATE SET quantity = EXCLUDED.quantity;

-- ============================================================
-- ROW LEVEL SECURITY (RLS) — Enable for production
-- ============================================================
ALTER TABLE pharmacies         ENABLE ROW LEVEL SECURITY;
ALTER TABLE pharmacy_users     ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicines          ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory          ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE fraud_medicines    ENABLE ROW LEVEL SECURITY;
ALTER TABLE fraud_alerts       ENABLE ROW LEVEL SECURITY;
ALTER TABLE gov_users          ENABLE ROW LEVEL SECURITY;
ALTER TABLE citizens           ENABLE ROW LEVEL SECURITY;

-- Allow public read on pharmacies and medicines (citizen portal)
CREATE POLICY "Public read pharmacies"  ON pharmacies  FOR SELECT USING (TRUE);
CREATE POLICY "Public read medicines"   ON medicines   FOR SELECT USING (TRUE);
CREATE POLICY "Public read inventory"   ON inventory   FOR SELECT USING (TRUE);
CREATE POLICY "Public read fraud_alerts" ON fraud_alerts FOR SELECT USING (TRUE);
CREATE POLICY "Public read fraud_medicines" ON fraud_medicines FOR SELECT USING (TRUE);

-- Allow insert on sales and inventory (pharmacy portal)
CREATE POLICY "Pharmacy insert sales"   ON sales_transactions FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "Pharmacy upsert inventory" ON inventory FOR ALL USING (TRUE);
CREATE POLICY "Pharmacy insert fraud_alerts" ON fraud_alerts FOR INSERT WITH CHECK (TRUE);

-- Allow gov to manage fraud_medicines
CREATE POLICY "Gov manage fraud_medicines" ON fraud_medicines FOR ALL USING (TRUE);
CREATE POLICY "Gov manage fraud_alerts"    ON fraud_alerts    FOR ALL USING (TRUE);

-- ============================================================
-- REALTIME (Enable for live dashboard updates)
-- IMPORTANT: Run these exact lines to make the Live Sales & Fraud Alerts work!
-- ============================================================
begin;
  -- remove the supabase_realtime publication
  drop publication if exists supabase_realtime;
  
  -- re-create the supabase_realtime publication with no tables
  create publication supabase_realtime;
commit;

-- Then add the specific tables you want to listen to:
ALTER PUBLICATION supabase_realtime ADD TABLE fraud_alerts;
ALTER PUBLICATION supabase_realtime ADD TABLE sales_transactions;
ALTER PUBLICATION supabase_realtime ADD TABLE pharmacies;
-- ============================================================
-- USEFUL VIEWS
-- ============================================================

-- Pharmacy with inventory summary
CREATE OR REPLACE VIEW pharmacy_inventory_summary AS
SELECT
  p.id AS pharmacy_id,
  p.name AS pharmacy_name,
  p.city,
  p.state,
  p.lat,
  p.lng,
  p.status,
  p.is_24h,
  p.hours,
  p.phone,
  COUNT(i.id)              AS total_medicines,
  SUM(i.quantity)          AS total_stock,
  SUM(CASE WHEN i.quantity = 0 THEN 1 ELSE 0 END)   AS out_of_stock_count,
  SUM(CASE WHEN i.quantity < 50 THEN 1 ELSE 0 END)  AS low_stock_count
FROM pharmacies p
LEFT JOIN inventory i ON i.pharmacy_id = p.id
GROUP BY p.id;

-- Daily sales summary per pharmacy
CREATE OR REPLACE VIEW daily_sales_summary AS
SELECT
  pharmacy_id,
  DATE(sold_at) AS sale_date,
  COUNT(*) AS transactions,
  SUM(quantity_sold) AS units_sold,
  SUM(total_amount)  AS revenue
FROM sales_transactions
GROUP BY pharmacy_id, DATE(sold_at);

-- Active fraud alerts with pharmacy details
CREATE OR REPLACE VIEW active_fraud_alerts_view AS
SELECT
  fa.id,
  fa.detected_at,
  fa.medicine_name,
  fa.quantity_sold,
  fa.status,
  fa.notes,
  p.name   AS pharmacy_name,
  p.city   AS pharmacy_city,
  p.state  AS pharmacy_state,
  p.phone  AS pharmacy_phone,
  fm.reason AS fraud_reason
FROM fraud_alerts fa
LEFT JOIN pharmacies p ON p.id = fa.pharmacy_id
LEFT JOIN fraud_medicines fm ON fm.id = fa.fraud_medicine_id
WHERE fa.status = 'open'
ORDER BY fa.detected_at DESC;

-- ============================================================
-- SEED: DEMO SALES TRANSACTIONS (Recent sales for dashboard)
-- ============================================================
WITH ph1 AS (SELECT id, name FROM pharmacies WHERE license_no='KL-EKM-001'),
     ph2 AS (SELECT id, name FROM pharmacies WHERE license_no='KL-EKM-002'),
     ph3 AS (SELECT id, name FROM pharmacies WHERE license_no='KL-EKM-003'),
     m1 AS (SELECT id, name FROM medicines WHERE name='Paracetamol 500mg'),
     m2 AS (SELECT id, name FROM medicines WHERE name='Cetirizine 10mg'),
     m3 AS (SELECT id, name FROM medicines WHERE name='Azithromycin 500mg'),
     m4 AS (SELECT id, name FROM medicines WHERE name='Metformin 500mg')
INSERT INTO sales_transactions (pharmacy_id, medicine_id, medicine_name, quantity_sold, selling_price, total_amount, sold_at)
SELECT ph1.id, m1.id, m1.name, 45, 18.00, 45*18.00, NOW() - INTERVAL '1 hour' FROM ph1, m1 UNION ALL
SELECT ph2.id, m4.id, m4.name, 120, 30.00, 120*30.00, NOW() - INTERVAL '3 hours' FROM ph2, m4 UNION ALL
SELECT ph3.id, m2.id, m2.name, 15, 12.00, 15*12.00, NOW() - INTERVAL '5 minutes' FROM ph3, m2 UNION ALL
SELECT ph1.id, m3.id, m3.name, 60, 55.00, 60*55.00, NOW() - INTERVAL '2 days' FROM ph1, m3 UNION ALL
-- Fake fraud sales
SELECT ph2.id, NULL, 'Fake Paracip 500', 80, 20.00, 1600.00, NOW() - INTERVAL '30 minutes' FROM ph2 UNION ALL
SELECT ph3.id, NULL, 'MaxFlu Syrup', 40, 45.00, 1800.00, NOW() - INTERVAL '2 hours' FROM ph3;

-- ============================================================
-- SEED: DEMO FRAUD ALERTS
-- ============================================================
WITH ph2 AS (SELECT id, name FROM pharmacies WHERE license_no='KL-EKM-002'),
     ph3 AS (SELECT id, name FROM pharmacies WHERE license_no='KL-EKM-003'),
     fm1 AS (SELECT id, medicine_name, reason FROM fraud_medicines WHERE medicine_name='Fake Paracip 500'),
     fm2 AS (SELECT id, medicine_name, reason FROM fraud_medicines WHERE medicine_name='MaxFlu Syrup')
INSERT INTO fraud_alerts (pharmacy_id, pharmacy_name, medicine_name, fraud_medicine_id, quantity_sold, detected_at, status, notes)
SELECT ph2.id, ph2.name, fm1.medicine_name, fm1.id, 80, NOW() - INTERVAL '30 minutes', 'open', 'Matched fraud entry. 80 units sold.' FROM ph2, fm1 UNION ALL
SELECT ph3.id, ph3.name, fm2.medicine_name, fm2.id, 40, NOW() - INTERVAL '2 hours', 'open', 'Matched CDSCO recall item.' FROM ph3, fm2;

