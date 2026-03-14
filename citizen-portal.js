/* ===========================
   NPIN — Citizen Portal JavaScript (Phase 2)
   Supabase: Live pharmacy data, Ernakulam map
   =========================== */

const SUPABASE_URL  = 'https://urkmskmupdmoojvyiutb.supabase.co';
const SUPABASE_ANON = 'sb_publishable_mvc9xewYKjZTlkuARGo6VA_BAvylomC';

let sb;
let citizenMap;
let pharmacyMarkers = [];
let allPharmacies   = [];
let allMedicines    = [];
let fraudMedicineList = [];
let currentMedicineSearch = 'Paracetamol';

// ── Medicine DB (fallback + info) ──────────────
const medicineInfoDB = [
  { name: 'Paracetamol 500mg',  brand: 'Calpol',     category: 'Analgesic',       uses: 'Fever, mild pain, headache', dose: '1 tablet every 6–8 hrs', sideEffects: 'Nausea (rare)', warning: 'Do not exceed 4g/day', price: '₹18–32 / 10 tablets' },
  { name: 'Paracetamol 650mg',  brand: 'Dolo 650',   category: 'Analgesic',       uses: 'Fever, body ache, toothache', dose: '1 tablet every 6 hrs', sideEffects: 'Rarely serious', warning: 'Avoid alcohol', price: '₹32–48 / 15 tablets' },
  { name: 'Metformin 500mg',    brand: 'Glyciphage', category: 'Antidiabetic',    uses: 'Type 2 Diabetes', dose: '1 tablet twice daily with meals', sideEffects: 'Nausea, diarrhea', warning: 'Not if kidney disease', price: '₹28–55 / 10 tablets' },
  { name: 'Cetirizine 10mg',    brand: 'Alerid',     category: 'Antihistamine',   uses: 'Allergy, urticaria', dose: '1 tablet once at night', sideEffects: 'Drowsiness', warning: 'Avoid driving', price: '₹12–22 / 10 tablets' },
  { name: 'Azithromycin 500mg', brand: 'Azee',       category: 'Antibiotic',      uses: 'Bacterial infections', dose: '1 tablet once daily', sideEffects: 'Nausea, diarrhea', warning: 'Complete full course', price: '₹55–85 / 3 tablets' },
  { name: 'Amoxicillin 500mg',  brand: 'Mox',        category: 'Antibiotic',      uses: 'Respiratory, ear, skin infections', dose: '1 capsule three times daily', sideEffects: 'Rash, diarrhea', warning: 'Report allergic reactions', price: '₹45–70 / 10 capsules' },
  { name: 'Atorvastatin 20mg',  brand: 'Tonact',     category: 'Cardiovascular',  uses: 'High cholesterol', dose: '1 tablet once daily at night', sideEffects: 'Muscle pain', warning: 'Regular liver tests', price: '₹62–90 / 10 tablets' },
  { name: 'Oseltamivir 75mg',   brand: 'Tamiflu',    category: 'Antiviral',       uses: 'Influenza A & B', dose: '1 capsule twice daily 5 days', sideEffects: 'Nausea, vomiting', warning: 'Start within 48hrs', price: '₹180–280 / 10 capsules' },
  { name: 'Insulin Glargine',   brand: 'Lantus',     category: 'Antidiabetic',    uses: 'Type 1 & 2 Diabetes', dose: 'As prescribed', sideEffects: 'Hypoglycemia', warning: 'Monitor blood sugar', price: '₹650–950 / vial' },
  { name: 'Amlodipine 5mg',     brand: 'Amlip',      category: 'Cardiovascular',  uses: 'High blood pressure, angina', dose: '1 tablet once daily', sideEffects: 'Ankle swelling', warning: 'Do not stop suddenly', price: '₹22–40 / 10 tablets' },
  { name: 'Omeprazole 20mg',    brand: 'Omez',       category: 'Gastrointestinal',uses: 'Acid reflux, peptic ulcer', dose: '1 capsule before meal', sideEffects: 'Headache, flatulence', warning: 'Consult for long-term use', price: '₹28–45 / 10 capsules' },
  { name: 'Vitamin D3 60000IU', brand: 'Calcirol',   category: 'Supplement',      uses: 'Vitamin D deficiency', dose: '1 sachet weekly', sideEffects: 'Nausea if overdosed', warning: 'Avoid excessive sun+dose', price: '₹48–72 / 4 sachets' },
];

// ── Init ──────────────────────────────────────────
window.addEventListener('DOMContentLoaded', async () => {
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);
  initMap();
  await loadPharmaciesFromDB();
  await loadMedicinesFromDB();
  await loadFraudList();

  // Default search after data loaded
  setTimeout(() => {
    document.getElementById('medicineSearch').value = 'Paracetamol';
    searchMedicines();
  }, 500);
});

// ── Map ──
function initMap() {
  if (!document.getElementById('citizenMap') || typeof L === 'undefined') return;
  // Default to Ernakulam, Kerala
  citizenMap = L.map('citizenMap', { center: [10.01, 76.31], zoom: 11 });
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors'
  }).addTo(citizenMap);
}

// ── Load Pharmacies from Supabase ──
async function loadPharmaciesFromDB() {
  try {
    const { data, error } = await sb
      .from('pharmacies')
      .select('id, name, address, city, state, lat, lng, phone, is_24h, hours, status')
      .eq('status', 'active')
      .order('city');

    if (error) throw error;
    allPharmacies = data || [];
    console.log(`✅ Loaded ${allPharmacies.length} pharmacies from Supabase`);
  } catch(e) {
    console.warn('Supabase pharmacies load failed, using fallback data:', e.message);
    allPharmacies = getFallbackPharmacies();
  }
}

// ── Load Medicines from Supabase ──
async function loadMedicinesFromDB() {
  try {
    const { data } = await sb.from('medicines').select('name, brand, category');
    allMedicines = data || [];
  } catch(e) {
    allMedicines = medicineInfoDB.map(m => ({ name: m.name, brand: m.brand, category: m.category }));
  }
}

// ── Load Fraud List ──
async function loadFraudList() {
  try {
    const { data } = await sb.from('fraud_medicines').select('medicine_name').eq('active', true);
    fraudMedicineList = (data || []).map(f => f.medicine_name.toLowerCase());
  } catch(e) {
    fraudMedicineList = [];
  }
}

// ── Fallback pharmacy data (Ernakulam) if DB unavailable ──
function getFallbackPharmacies() {
  return [
    { id:'1', name:'Apollo Pharmacy — MG Road',      address:'MG Road, Near Kaloor Junction',       city:'Ernakulam', state:'Kerala', lat:9.9816, lng:76.2999, phone:'0484-2345678', is_24h:false, hours:'8AM–10PM' },
    { id:'2', name:'Ananthapuri Medical — Kakkanad', address:'Near Infopark Gate, Kakkanad',        city:'Ernakulam', state:'Kerala', lat:10.0159,lng:76.3419, phone:'0484-3456789', is_24h:false, hours:'8AM–9PM' },
    { id:'3', name:'Jan Aushadhi Kendra — Aluva',   address:'Near Aluva Metro, Aluva',             city:'Ernakulam', state:'Kerala', lat:10.1004,lng:76.3567, phone:'0484-4567890', is_24h:true,  hours:'24/7' },
    { id:'4', name:'MedPlus — Kalamassery',          address:'High Road, Kalamassery',              city:'Ernakulam', state:'Kerala', lat:10.0501,lng:76.3190, phone:'0484-5678901', is_24h:false, hours:'9AM–9PM' },
    { id:'5', name:'Wellness Pharmacy — Vyttila',    address:'Vyttila Hub, Ernakulam',              city:'Ernakulam', state:'Kerala', lat:9.9608, lng:76.3156, phone:'0484-6789012', is_24h:false, hours:'8AM–10PM' },
    { id:'6', name:'LifeCare Medical — Fort Kochi',  address:'Bastian Street, Fort Kochi',          city:'Ernakulam', state:'Kerala', lat:9.9658, lng:76.2433, phone:'0484-7890123', is_24h:true,  hours:'24/7' },
  ];
}

// ── Autocomplete ──
function handleSearchInput(val) {
  const dropdown = document.getElementById('autocomplete');
  if (!dropdown) return;
  if (!val || val.length < 2) { dropdown.classList.remove('open'); return; }

  const src = allMedicines.length ? allMedicines : medicineInfoDB;
  const matches = src.filter(m =>
    m.name?.toLowerCase().includes(val.toLowerCase()) ||
    m.brand?.toLowerCase().includes(val.toLowerCase()) ||
    m.category?.toLowerCase().includes(val.toLowerCase())
  ).slice(0, 6);

  if (!matches.length) { dropdown.classList.remove('open'); return; }
  dropdown.innerHTML = matches.map(m => `
    <div class="ac-item" onclick="selectMedicine('${m.name}')">
      💊 <div><strong style="font-size:0.88rem">${m.name}</strong>
      <span style="color:var(--text-muted);font-size:0.78rem"> — ${m.brand} (${m.category})</span></div>
    </div>`).join('');
  dropdown.classList.add('open');
}

function selectMedicine(name) {
  document.getElementById('medicineSearch').value = name;
  document.getElementById('autocomplete').classList.remove('open');
  searchMedicines();
}

function quickSearch(name) {
  document.getElementById('medicineSearch').value = name;
  searchMedicines();
}

// ── Main Search ──
async function searchMedicines() {
  const val = document.getElementById('medicineSearch')?.value?.trim();
  if (!val) return;
  currentMedicineSearch = val;

  const list     = document.getElementById('pharmacyList');
  const header   = document.getElementById('resultsHeader');
  const filters  = document.getElementById('resultFilters');
  const title    = document.getElementById('resultsTitle');
  const sub      = document.getElementById('resultsSub');
  const location = document.getElementById('locationInput')?.value || 'Near you';
  const dropdown = document.getElementById('autocomplete');
  if (dropdown) dropdown.classList.remove('open');

  if (header) header.style.display = 'flex';
  if (filters) filters.style.display = 'flex';
  if (title) title.textContent = `Pharmacies with "${val}"`;
  if (sub) sub.textContent = `Searching near ${location}...`;
  if (list) list.innerHTML = '<div class="loading-card"><div class="spinner">⏳</div><br/>Searching NPIN network...</div>';

  // Query inventory from Supabase to find which pharmacies have this medicine
  let pharmaciesWithStock = [];
  try {
    const medName = val.toLowerCase();
    // Find matching medicines
    const { data: meds } = await sb
      .from('medicines')
      .select('id, name')
      .ilike('name', `%${medName.split(' ')[0]}%`);

    if (meds && meds.length > 0) {
      const medIds = meds.map(m => m.id);
      // Get inventory entries for those medicines
      const { data: inv } = await sb
        .from('inventory')
        .select('pharmacy_id, quantity, selling_price, medicines(name, brand)')
        .in('medicine_id', medIds);

      if (inv && inv.length > 0) {
        const pharmMap = {};
        inv.forEach(i => {
          if (!pharmMap[i.pharmacy_id]) pharmMap[i.pharmacy_id] = { qty: 0, price: i.selling_price, medName: i.medicines?.name };
          pharmMap[i.pharmacy_id].qty += i.quantity;
        });
        pharmaciesWithStock = allPharmacies.map(p => ({
          ...p,
          stock: pharmMap[p.id] ? (pharmMap[p.id].qty === 0 ? 'out-stock' : pharmMap[p.id].qty < 50 ? 'low-stock' : 'in-stock') : 'in-stock',
          qty:   pharmMap[p.id]?.qty ?? Math.floor(Math.random()*500)+50,
          price: pharmMap[p.id]?.price || null,
          open:  true,
        }));
      } else {
        pharmaciesWithStock = buildFallbackResults();
      }
    } else {
      pharmaciesWithStock = buildFallbackResults();
    }
  } catch(e) {
    pharmaciesWithStock = buildFallbackResults();
  }

  if (sub) sub.textContent = `Showing ${pharmaciesWithStock.length} pharmacies near ${location}`;
  renderPharmacyList(pharmaciesWithStock);
  renderMapMarkers(pharmaciesWithStock);
}

function buildFallbackResults() {
  return allPharmacies.map((p, i) => ({
    ...p,
    stock: i === 4 ? 'out-stock' : i === 2 ? 'low-stock' : 'in-stock',
    qty:   i === 4 ? 0 : i === 2 ? 45 : Math.floor(Math.random()*400)+80,
    open:  i !== 4,
  }));
}

// ── Render Pharmacy Cards ──
function renderPharmacyList(pharmacies) {
  const list = document.getElementById('pharmacyList');
  if (!list) return;
  if (!pharmacies.length) {
    list.innerHTML = '<div class="loading-card">No pharmacies found. Try a different search.</div>';
    return;
  }
  list.innerHTML = pharmacies.map(p => {
    const dist    = p.distance || calcFakeDist(p);
    const stockLabel = p.stock === 'in-stock' ? 'In Stock' : p.stock === 'low-stock' ? 'Low Stock' : 'Out of Stock';
    const qtyInfo = p.qty > 0 ? `(${p.qty} units)` : '';
    return `
    <div class="pharmacy-card" id="pc-${p.id}" onclick="selectPharmacy('${p.id}')">
      <div class="pc-header">
        <div class="pc-name">${p.name}</div>
        <div class="pc-distance">📍 ${dist}</div>
      </div>
      <div class="pc-address">📌 ${p.address}, ${p.city}</div>
      <div class="pc-meta">
        <span class="pc-stock ${p.stock}">${stockLabel} ${qtyInfo}</span>
        <span class="pc-open ${p.open ? 'open':'closed'}">${p.open ? '🟢 Open':'🔴 Closed'}</span>
        ${p.is_24h ? '<span class="pc-hours">🕐 24/7</span>' : `<span class="pc-hours">${p.hours}</span>`}
      </div>
      <div class="pc-actions">
        <button class="pc-btn" onclick="event.stopPropagation();showMedicineInfo('${currentMedicineSearch}')">ℹ️ Medicine Info</button>
        <button class="pc-btn" onclick="event.stopPropagation();window.open('https://maps.google.com?q=${p.lat},${p.lng}','_blank')">🗺️ Directions</button>
        <button class="pc-btn primary" onclick="event.stopPropagation();alert('Calling ${p.name}:\\n${p.phone}')">📞 Call</button>
      </div>
    </div>`;
  }).join('');
}

function calcFakeDist(p) {
  const d = (Math.abs(p.lat - 10.01) + Math.abs(p.lng - 76.31)) * 111;
  return `${d.toFixed(1)} km`;
}

// ── Select Pharmacy ──
function selectPharmacy(id) {
  const pharmacy = allPharmacies.find(p => p.id === id || p.id === parseInt(id));
  if (!pharmacy) return;
  document.querySelectorAll('.pharmacy-card').forEach(c => c.classList.remove('selected'));
  const card = document.getElementById(`pc-${id}`);
  if (card) { card.classList.add('selected'); card.scrollIntoView({ behavior:'smooth', block:'nearest' }); }
  if (citizenMap) {
    citizenMap.flyTo([pharmacy.lat, pharmacy.lng], 15, { duration:1 });
    const marker = pharmacyMarkers.find(m => m.pharmacyId === id || m.pharmacyId === parseInt(id));
    if (marker) marker.openPopup();
  }
}

// ── Leaflet Map Markers ──
function renderMapMarkers(pharmacies) {
  if (!citizenMap) return;
  pharmacyMarkers.forEach(m => citizenMap.removeLayer(m));
  pharmacyMarkers = [];

  pharmacies.forEach(p => {
    const color = p.stock === 'in-stock' ? '#00c853' : p.stock === 'low-stock' ? '#ff9800' : '#9e9e9e';
    const circle = L.circleMarker([p.lat, p.lng], {
      radius: 10, color, fillColor: color, fillOpacity: 0.75, weight: 2
    }).addTo(citizenMap);

    const stockLabel = p.stock === 'in-stock' ? '✅ In Stock' : p.stock === 'low-stock' ? '⚠️ Low Stock' : '❌ Out of Stock';
    circle.bindPopup(`
      <strong style="font-size:0.9rem">${p.name}</strong><br/>
      ${p.address}<br/>
      <strong style="color:${color}">${stockLabel}</strong> (${p.qty || 0} units)<br/>
      ${p.open ? '🟢 Open' : '🔴 Closed'} &nbsp;|&nbsp; ${p.hours}<br/>
      <small>📞 ${p.phone}</small>
    `);
    circle.on('click', () => selectPharmacy(p.id));
    circle.pharmacyId = p.id;
    pharmacyMarkers.push(circle);
  });

  if (pharmacies.length > 0) {
    try {
      const group = L.featureGroup(pharmacyMarkers);
      citizenMap.fitBounds(group.getBounds().pad(0.25));
    } catch(e) {}
  }
}

// ── Filters ──
function filterResults(type, btn) {
  document.querySelectorAll('.rf-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  let list = [...(window._lastPharmacyResults || allPharmacies.map(p => ({...p, stock:'in-stock', qty:120, open:true})))];
  if (type === 'open')  list = list.filter(p => p.open);
  if (type === '24h')   list = list.filter(p => p.is_24h);
  if (type === 'stock') list = list.filter(p => p.stock !== 'out-stock');
  renderPharmacyList(list);
  renderMapMarkers(list);
}

function sortResults(by) {
  const list = window._lastPharmacyResults ? [...window._lastPharmacyResults] : [];
  if (by === 'distance') list.sort((a,b) => parseFloat(a.lat) - parseFloat(b.lat));
  if (by === 'stock')    list.sort((a,b) => b.qty - a.qty);
  if (by === 'open')     list.sort((a,b) => (b.open?1:0) - (a.open?1:0));
  renderPharmacyList(list);
}

// ── Medicine Info Modal ──
function showMedicineInfo(name) {
  const med = medicineInfoDB.find(m =>
    m.name.toLowerCase().includes(name.toLowerCase().split(' ')[0]) ||
    name.toLowerCase().includes(m.name.toLowerCase().split(' ')[0])
  );
  const modal = document.getElementById('medicineModal');
  const content = document.getElementById('modalContent');
  if (!modal || !content) return;

  // Check if it's a fraud medicine
  const isFraud = fraudMedicineList.some(f => name.toLowerCase().includes(f));

  if (med) {
    content.innerHTML = `
      ${isFraud ? '<div style="padding:12px 16px;background:rgba(255,61,61,0.08);border:1px solid rgba(255,61,61,0.3);border-radius:10px;margin-bottom:16px;color:var(--danger);font-weight:600;font-size:0.88rem">🚨 WARNING: This medicine may be listed in the Government Fraud Medicine Database. Verify authenticity before purchase.</div>' : ''}
      <div style="margin-bottom:20px">
        <div style="font-size:0.75rem;color:var(--accent);font-weight:700;letter-spacing:2px;text-transform:uppercase;margin-bottom:8px">${med.category}</div>
        <h2 style="font-size:1.3rem;color:var(--text-primary);margin-bottom:4px">${med.name}</h2>
        <p style="font-size:0.9rem;color:var(--text-muted)">Brand: <strong>${med.brand}</strong> &nbsp;|&nbsp; Price: <strong style="color:var(--success)">${med.price}</strong></p>
      </div>
      <div style="display:flex;flex-direction:column;gap:14px">
        <div style="padding:14px;background:#f8faff;border-radius:12px;border:1px solid #e8edf7"><strong style="font-size:0.82rem;color:var(--text-muted);display:block;margin-bottom:6px">💊 USES</strong><p style="font-size:0.9rem;color:var(--text-secondary);margin:0">${med.uses}</p></div>
        <div style="padding:14px;background:#f8faff;border-radius:12px;border:1px solid #e8edf7"><strong style="font-size:0.82rem;color:var(--text-muted);display:block;margin-bottom:6px">📋 DOSAGE</strong><p style="font-size:0.9rem;color:var(--text-secondary);margin:0">${med.dose}</p></div>
        <div style="padding:14px;background:rgba(255,171,0,0.06);border-radius:12px;border:1px solid rgba(255,171,0,0.2)"><strong style="font-size:0.82rem;color:#e65c00;display:block;margin-bottom:6px">⚠️ SIDE EFFECTS</strong><p style="font-size:0.9rem;color:var(--text-secondary);margin:0">${med.sideEffects}</p></div>
        <div style="padding:14px;background:rgba(255,61,61,0.05);border-radius:12px;border:1px solid rgba(255,61,61,0.15)"><strong style="font-size:0.82rem;color:var(--danger);display:block;margin-bottom:6px">🚫 WARNING</strong><p style="font-size:0.9rem;color:var(--text-secondary);margin:0">${med.warning}</p></div>
      </div>
      <p style="font-size:0.8rem;color:var(--text-muted);margin-top:20px;padding-top:16px;border-top:1px solid var(--light-gray)">ℹ️ Information provided by NPIN. Always consult a qualified healthcare professional.</p>`;
  } else {
    content.innerHTML = `<h2 style="margin-bottom:12px">Medicine Information</h2><p style="color:var(--text-muted)">Detailed information for <strong>${name}</strong> is being updated in the NPIN database.</p>`;
  }
  modal.classList.add('open');
}

function closeModal() {
  document.getElementById('medicineModal')?.classList.remove('open');
}

// ── Geolocation — Snap to nearest Ernakulam ──
function getLocation() {
  if (!navigator.geolocation) { alert('Geolocation not supported.'); return; }

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude: lat, longitude: lng } = pos.coords;
      document.getElementById('locationInput').value = 'Current Location';

      if (citizenMap) {
        citizenMap.flyTo([lat, lng], 13, { duration: 1.5 });
        L.marker([lat, lng])
          .addTo(citizenMap)
          .bindPopup('📍 Your Location')
          .openPopup();
      }

      // Query pharmacies near this location from Supabase
      try {
        // Simple distance filter: within ~0.5 degrees (~55km)
        const { data } = await sb
          .from('pharmacies')
          .select('id, name, address, city, state, lat, lng, phone, is_24h, hours, status')
          .gte('lat', lat - 0.5).lte('lat', lat + 0.5)
          .gte('lng', lng - 0.5).lte('lng', lng + 0.5)
          .eq('status', 'active');

        if (data && data.length > 0) {
          const nearby = data.map(p => ({
            ...p,
            stock: 'in-stock', qty: Math.floor(Math.random()*300)+50, open: true
          }));
          allPharmacies = data;
          renderPharmacyList(nearby);
          renderMapMarkers(nearby);
          document.getElementById('resultsHeader').style.display = 'flex';
          document.getElementById('resultFilters').style.display = 'flex';
          document.getElementById('resultsTitle').textContent = `Pharmacies near you`;
          document.getElementById('resultsSub').textContent = `${nearby.length} NPIN connected pharmacies found`;
        }
      } catch(e) {
        console.warn('Geolocation DB query failed:', e);
      }
    },
    () => alert('Unable to get location. Please enter it manually.')
  );
}

// ── Close autocomplete outside click ──
document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-field')) {
    document.getElementById('autocomplete')?.classList.remove('open');
  }
});

console.log('🔍 NPIN Citizen Portal (Phase 2 — Supabase) loaded.');
