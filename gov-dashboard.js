/* ===========================
   NPIN — Gov Dashboard JavaScript (Phase 2)
   Supabase: Live Fraud Alerts, Fraud Medicine List,
   Pharmacy Data, Real-time subscriptions
   =========================== */

const SUPABASE_URL  = 'https://wkvxtsxwnlgdgzeuvnhx.supabase.co';
const SUPABASE_ANON = 'sb_publishable_OjlQwTTw7RjjdC3F-IKlkg_KMvDuV5x';

let sb;
let fraudMedicineList = [];
let fraudAlertsList   = [];
let pharmacyList      = [];

const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const states = ['Maharashtra','UP','Tamil Nadu','Karnataka','Gujarat','Rajasthan','West Bengal','Bihar','Telangana','Punjab'];
function rnd(a,b){return Math.floor(Math.random()*(b-a+1))+a;}
function rndArr(n,a,b){return Array.from({length:n},()=>rnd(a,b));}

// ── Init ──────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);
  updateClock();
  setInterval(updateClock, 1000);

  // Load charts (static analytics)
  initCharts();

  // Load live Supabase data
  await loadFraudMedicines();
  await loadFraudAlerts();
  await loadPharmacyTable();
  await loadLiveSalesFeed();

  // Real-time subscriptions
  subscribeToFraudAlerts();
  subscribeToLiveSales();

  // Chart filter buttons
  document.querySelectorAll('.cf-btn').forEach(btn => {
    btn.addEventListener('click', function() {
      this.closest('.chart-filters').querySelectorAll('.cf-btn').forEach(b => b.classList.remove('active'));
      this.classList.add('active');
    });
  });
});

// ── Clock ──
function updateClock() {
  const el = document.getElementById('dashTime');
  if (!el) return;
  el.textContent = new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit'}) + ' IST';
}

// ── Sidebar / Nav ──
function toggleSidebar() {
  const s = document.getElementById('sidebar');
  const m = document.querySelector('.dash-main');
  if(s) s.classList.toggle('collapsed');
  if(m) m.classList.toggle('expanded');
}

function setActive(el, section) {
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  el.classList.add('active');
  const t = document.getElementById(section);
  if(t) t.scrollIntoView({behavior:'smooth', block:'start'});
}

function toggleAlerts() {
  const p = document.getElementById('alertsPanel');
  if(p) p.classList.toggle('open');
}

// ── Supabase: Load Fraud Medicine List ──
async function loadFraudMedicines() {
  try {
    const { data } = await sb.from('fraud_medicines').select('*').eq('active', true).order('added_at', {ascending:false});
    fraudMedicineList = data || [];
    renderFraudMedicineManager();
    renderFraudListForBilling();
  } catch(e) {
    console.error('loadFraudMedicines:', e);
    fraudMedicineList = getDefaultFraudList();
    renderFraudMedicineManager();
  }
}

function getDefaultFraudList() {
  return [
    { id:'1', medicine_name:'Fake Paracip 500', brand:'Paracip', reason:'No valid manufacturing license. Counterfeit batch.', added_at: new Date().toISOString() },
    { id:'2', medicine_name:'MaxFlu Syrup', brand:'MaxFlu', reason:'Sub-standard formula. CDSCO recall #2026-012.', added_at: new Date().toISOString() },
    { id:'3', medicine_name:'ZeroVax Drops', brand:'ZeroVax', reason:'Falsely labelled vaccine. Not in pharmacopoeia.', added_at: new Date().toISOString() },
    { id:'4', medicine_name:'QuikCure Tablet', brand:'QuikCure', reason:'Contains undisclosed controlled substance.', added_at: new Date().toISOString() },
  ];
}

function renderFraudMedicineManager() {
  const el = document.getElementById('fraudMedicineTable');
  if (!el) return;

  if (!fraudMedicineList.length) {
    el.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-muted)">No fraud medicines listed.</td></tr>';
    return;
  }

  el.innerHTML = fraudMedicineList.map(f => `
    <tr id="frow-${f.id}">
      <td><strong style="color:var(--danger)">${f.medicine_name}</strong></td>
      <td>${f.brand || '—'}</td>
      <td style="font-size:0.82rem;color:var(--text-muted)">${f.reason.substring(0,80)}${f.reason.length>80?'…':''}</td>
      <td style="font-size:0.78rem;color:var(--text-muted)">${new Date(f.added_at).toLocaleDateString('en-IN')}</td>
      <td>
        <button class="action-btn remove-btn" onclick="removeFraudMedicine('${f.id}')">🗑️ Remove</button>
      </td>
    </tr>`).join('');
}

// ── Add Fraud Medicine ──
async function addFraudMedicine() {
  const name   = document.getElementById('newFraudName')?.value?.trim();
  const brand  = document.getElementById('newFraudBrand')?.value?.trim();
  const reason = document.getElementById('newFraudReason')?.value?.trim();
  const msg    = document.getElementById('fraudAddMsg');

  if (!name || !reason) {
    if(msg) { msg.textContent='⚠️ Medicine name and reason are required.'; msg.style.color='var(--danger)'; }
    return;
  }

  try {
    const { error } = await sb.from('fraud_medicines').insert({
      medicine_name: name,
      brand: brand || null,
      reason,
      active: true,
      added_at: new Date().toISOString(),
    });
    if(error) throw error;
    if(msg) { msg.textContent='✅ Added to fraud list. Pharmacies selling this will be alerted.'; msg.style.color='var(--success)'; }
    document.getElementById('newFraudName').value  = '';
    document.getElementById('newFraudBrand').value = '';
    document.getElementById('newFraudReason').value = '';
    await loadFraudMedicines();
  } catch(e) {
    // Demo fallback
    const newItem = { id: Date.now().toString(), medicine_name: name, brand: brand||'', reason, added_at: new Date().toISOString() };
    fraudMedicineList.unshift(newItem);
    renderFraudMedicineManager();
    if(msg) { msg.textContent='✅ [Demo] Added locally. Connect Supabase for persistence.'; msg.style.color='var(--success)'; }
  }
}

// ── Remove Fraud Medicine ──
async function removeFraudMedicine(id) {
  if(!confirm('Remove this medicine from the fraud list?')) return;
  try {
    await sb.from('fraud_medicines').update({ active: false }).eq('id', id);
  } catch(e) {}
  fraudMedicineList = fraudMedicineList.filter(f => f.id !== id);
  renderFraudMedicineManager();
}

// ── Load Fraud Alerts (from Supabase) ──
async function loadFraudAlerts() {
  try {
    const { data } = await sb
      .from('fraud_alerts')
      .select('*, pharmacies(name,city,state)')
      .eq('status','open')
      .order('detected_at', {ascending:false})
      .limit(20);
    fraudAlertsList = data || [];
    renderFraudAlerts();
    updateAlertCount(fraudAlertsList.length);
  } catch(e) {
    console.error('loadFraudAlerts:', e);
    fraudAlertsList = getDemoAlerts();
    renderFraudAlerts();
    updateAlertCount(fraudAlertsList.length);
  }
}

function getDemoAlerts() {
  return [
    { id:'a1', detected_at: new Date(Date.now()-300000).toISOString(), medicine_name:'Fake Paracip 500', quantity_sold:80, status:'open', pharmacy_name:'RajMedical, Lucknow', pharmacies:{name:'RajMedical Stores',city:'Lucknow',state:'UP'}, notes:'Matched fraud entry. 80 units sold in single transaction.' },
    { id:'a2', detected_at: new Date(Date.now()-900000).toISOString(), medicine_name:'MaxFlu Syrup', quantity_sold:45, status:'open', pharmacy_name:'XpressMed, Kanpur', pharmacies:{name:'XpressPharmacy',city:'Kanpur',state:'UP'}, notes:'Matched CDSCO recall item.' },
    { id:'a3', detected_at: new Date(Date.now()-3600000).toISOString(), medicine_name:'QuikCure Tablet', quantity_sold:120, status:'open', pharmacy_name:'LifeCare, Allahabad',pharmacies:{name:'LifeCare Stores',city:'Allahabad',state:'UP'}, notes:'Controlled substance alert.' },
  ];
}

function renderFraudAlerts() {
  const el = document.getElementById('fraudAlertsContainer');
  if (!el) return;

  if (!fraudAlertsList.length) {
    el.innerHTML = '<div class="insight-box" style="background:rgba(0,200,83,0.06);border-color:rgba(0,200,83,0.2)"><strong style="color:var(--success)">✅ No open fraud alerts.</strong> All pharmacies operating normally.</div>';
    return;
  }

  el.innerHTML = fraudAlertsList.map(a => {
    const ph   = a.pharmacies || {};
    const time = new Date(a.detected_at).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
    return `
    <div class="fraud-alert-card" id="fa-${a.id}">
      <div class="fac-header">
        <div class="fac-icon">🚨</div>
        <div class="fac-info">
          <div class="fac-title">Fraud Medicine Sold: <strong style="color:var(--danger)">${a.medicine_name}</strong></div>
          <div class="fac-pharmacy">🏪 ${ph.name || a.pharmacy_name} — ${ph.city || ''}, ${ph.state || ''}</div>
          <div class="fac-meta">📦 Qty Sold: <strong>${a.quantity_sold || '—'}</strong> &nbsp;|&nbsp; 🕐 ${time}</div>
          ${a.notes ? `<div class="fac-note">${a.notes}</div>` : ''}
        </div>
        <div class="fac-actions">
          <button class="action-btn investigate-btn" onclick="updateAlertStatus('${a.id}','investigating')">🔍 Investigate</button>
          <button class="action-btn resolve-btn" onclick="updateAlertStatus('${a.id}','resolved')">✅ Resolve</button>
          <button class="action-btn dismiss-btn" onclick="updateAlertStatus('${a.id}','dismissed')">✕ Dismiss</button>
        </div>
      </div>
    </div>`;
  }).join('');
}

async function updateAlertStatus(id, status) {
  const card = document.getElementById(`fa-${id}`);
  try {
    await sb.from('fraud_alerts').update({ status }).eq('id', id);
  } catch(e) {}
  fraudAlertsList = fraudAlertsList.filter(a => a.id !== id);
  renderFraudAlerts();
  updateAlertCount(fraudAlertsList.length);
}

function updateAlertCount(n) {
  const badge = document.getElementById('alertCountBadge');
  const nav   = document.querySelector('.nav-badge.danger');
  const header = document.querySelector('.alert-count');
  if(badge)  badge.textContent = n;
  if(nav)    nav.textContent   = n;
  if(header) header.textContent = n;
}

// ── Real-time Subscription ──
function subscribeToFraudAlerts() {
  try {
    sb.channel('fraud_alerts_live')
      .on('postgres_changes', { event:'INSERT', schema:'public', table:'fraud_alerts' }, (payload) => {
        const newAlert = payload.new;
        fraudAlertsList.unshift(newAlert);
        renderFraudAlerts();
        updateAlertCount(fraudAlertsList.length);
        showGovToast(`🚨 New Fraud Alert: ${newAlert.medicine_name} sold at ${newAlert.pharmacy_name}`, 6000);
      })
      .subscribe();
  } catch(e) { console.warn('Realtime subscription failed:', e); }
}

function showGovToast(msg, duration=4000) {
  const existing = document.getElementById('govToast');
  if(existing) { existing.remove(); }
  const t = document.createElement('div');
  t.id = 'govToast';
  t.style.cssText = `position:fixed;bottom:28px;right:28px;background:rgba(10,45,110,0.97);color:white;padding:14px 22px;border-radius:10px;border-left:4px solid var(--danger);font-size:0.9rem;font-weight:500;box-shadow:0 8px 30px rgba(0,0,0,0.3);z-index:9999;max-width:360px;`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), duration);
}

// ── Pharmacy Network Table (from Supabase) ──
async function loadPharmacyTable() {
  const tbody = document.getElementById('pharmacyTableBody');
  if(!tbody) return;
  try {
    const { data } = await sb.from('pharmacies').select('*').order('joined_at',{ascending:false});
    pharmacyList = data || [];
    renderPharmacyTable(pharmacyList);
  } catch(e) {
    renderPharmacyTableDemo();
  }
}

function renderPharmacyTable(data) {
  const tbody = document.getElementById('pharmacyTableBody');
  if (!tbody) return;
  if(!data.length) { tbody.innerHTML='<tr><td colspan="8" style="text-align:center;padding:20px;">No pharmacies found.</td></tr>'; return; }
  tbody.innerHTML = data.map(p => `
    <tr>
      <td><code style="font-size:0.75rem;color:var(--accent)">${p.license_no}</code></td>
      <td><strong>${p.name}</strong></td>
      <td>${p.city}</td>
      <td>${p.state}</td>
      <td>—</td>
      <td><span class="status-pill ${p.status}">${p.status}</span></td>
      <td style="color:var(--text-muted);font-size:0.8rem">Active</td>
      <td><button onclick="alert('Viewing ${p.name}')" style="background:none;border:1px solid var(--light-gray);padding:4px 10px;border-radius:6px;cursor:pointer;font-size:0.75rem;color:var(--accent);font-family:Inter,sans-serif">View</button></td>
    </tr>`).join('');
}

function renderPharmacyTableDemo() {
  const tbody = document.getElementById('pharmacyTableBody');
  if(!tbody) return;
  const demo = [
    {license_no:'KL-EKM-001', name:'Apollo Pharmacy MG Road', city:'Ernakulam', state:'Kerala', status:'active'},
    {license_no:'KL-EKM-002', name:'Ananthapuri — Kakkanad', city:'Ernakulam', state:'Kerala', status:'active'},
    {license_no:'KL-EKM-003', name:'Jan Aushadhi Kendra Aluva', city:'Ernakulam', state:'Kerala', status:'active'},
    {license_no:'KL-EKM-004', name:'MedPlus Kalamassery', city:'Ernakulam', state:'Kerala', status:'active'},
    {license_no:'KL-EKM-005', name:'Wellness Pharmacy Vyttila', city:'Ernakulam', state:'Kerala', status:'active'},
    {license_no:'KL-EKM-006', name:'LifeCare Fort Kochi', city:'Ernakulam', state:'Kerala', status:'active'},
  ];
  renderPharmacyTable(demo);
}

function filterPharmacies(searchVal) {
  const s = searchVal || document.getElementById('pharmacySearch')?.value || '';
  const statusVal = document.getElementById('statusFilter')?.value || '';
  const filtered = pharmacyList.filter(p => {
    const ms = !s || p.name?.toLowerCase().includes(s.toLowerCase()) || p.city?.toLowerCase().includes(s.toLowerCase()) || p.state?.toLowerCase().includes(s.toLowerCase());
    const mStatus = !statusVal || p.status === statusVal;
    return ms && mStatus;
  });
  renderPharmacyTable(filtered.length ? filtered : pharmacyList);
}

// ── State Rankings (sidebar in geo section) ──
const stateRankingEl = document.getElementById('stateRanking');
if (stateRankingEl) {
  const ranked = [
    {name:'Maharashtra',val:'48.2L',pct:100},{name:'Uttar Pradesh',val:'42.1L',pct:87},
    {name:'Tamil Nadu',val:'38.7L',pct:80},{name:'Karnataka',val:'35.4L',pct:73},
    {name:'Gujarat',val:'31.8L',pct:66},{name:'Kerala',val:'28.5L',pct:59},
    {name:'West Bengal',val:'26.9L',pct:56},
  ];
  stateRankingEl.innerHTML = ranked.map((s,i)=>`
    <div class="sr-item">
      <span class="sr-rank">${i+1}</span>
      <span class="sr-name">${s.name}</span>
      <div class="sr-bar-wrap"><div class="sr-bar" style="width:${s.pct}%"></div></div>
      <span class="sr-val">${s.val}</span>
    </div>`).join('');
}

// ── Charts (unchanged from Phase 1) ──
function initCharts() {
  Chart.defaults.font.family = "'Inter', sans-serif";
  Chart.defaults.color = '#7a8aab';

  // Sales Line
  const salesLineCtx = document.getElementById('salesLineChart')?.getContext('2d');
  if (salesLineCtx) {
    const labels = Array.from({length:30},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(29-i));return d.toLocaleDateString('en-IN',{day:'numeric',month:'short'});});
    const salesData = rndArr(30,800000,2200000);
    salesData[22]=2800000; salesData[23]=3100000; salesData[24]=2950000;
    new Chart(salesLineCtx,{type:'line',data:{labels,datasets:[
      {label:'Total Sales (Units)',data:salesData,borderColor:'#1e90ff',backgroundColor:'rgba(30,144,255,0.08)',fill:true,tension:0.4,pointRadius:0,borderWidth:2},
      {label:'Flu Medicine Sales',data:rndArr(30,50000,400000).map((v,i)=>i>=22?v*4:v),borderColor:'#ff9800',backgroundColor:'rgba(255,152,0,0.06)',fill:true,tension:0.4,pointRadius:0,borderWidth:2,borderDash:[4,4]}
    ]},options:{responsive:true,plugins:{legend:{position:'top',labels:{boxWidth:12,padding:16}}},scales:{x:{grid:{display:false},ticks:{maxTicksLimit:8}},y:{grid:{color:'#f0f3fb'},ticks:{callback:v=>(v/1000000).toFixed(1)+'M'}}}}});
  }

  // Category Pie
  const catPieCtx = document.getElementById('categoryPieChart')?.getContext('2d');
  if(catPieCtx){ new Chart(catPieCtx,{type:'doughnut',data:{labels:['Antibiotics','Analgesics','Antidiabetics','Cardiovascular','Antiviral','Others'],datasets:[{data:[23,18,15,17,12,15],backgroundColor:['#1e90ff','#00c853','#ff9800','#9c27b0','#f44336','#607d8b'],borderWidth:0,hoverOffset:8}]},options:{responsive:true,cutout:'65%',plugins:{legend:{position:'bottom',labels:{boxWidth:10,padding:12,font:{size:11}}}}}}); }

  // State Bar
  const stateBarCtx = document.getElementById('stateBarChart')?.getContext('2d');
  if(stateBarCtx){ new Chart(stateBarCtx,{type:'bar',data:{labels:states,datasets:[{label:'Medicine Units Sold (Lakhs)',data:[48.2,42.1,38.7,35.4,31.8,28.5,26.9,22.4,19.8,17.2],backgroundColor:states.map((_,i)=>i===0?'rgba(255,152,0,0.8)':'rgba(30,144,255,0.7)'),borderRadius:6,borderSkipped:false}]},options:{responsive:true,plugins:{legend:{display:false}},scales:{x:{grid:{display:false}},y:{grid:{color:'#f0f3fb'},ticks:{callback:v=>v+'L'}}}}}); }

  // Time Radar
  const timeCtx = document.getElementById('timeChart')?.getContext('2d');
  if(timeCtx){ new Chart(timeCtx,{type:'radar',data:{labels:['6AM','9AM','12PM','3PM','6PM','9PM'],datasets:[{label:'Sales Volume',data:[15,65,80,55,90,45],borderColor:'#1e90ff',backgroundColor:'rgba(30,144,255,0.12)',pointBackgroundColor:'#1e90ff',borderWidth:2}]},options:{responsive:true,plugins:{legend:{display:false}},scales:{r:{beginAtZero:true,grid:{color:'#f0f3fb'}}}}}); }

  // Disease Chart
  const diseaseCtx = document.getElementById('diseaseChart')?.getContext('2d');
  if(diseaseCtx){ const wks=['W1','W2','W3','W4','W5','W6','W7','W8','W9','W10','W11','W12']; new Chart(diseaseCtx,{type:'line',data:{labels:wks,datasets:[{label:'Flu Medicine Units Sold',data:[12000,13500,11800,14200,16000,22000,35000,58000,82000,91000,87000,94000],borderColor:'#ff5722',backgroundColor:'rgba(255,87,34,0.08)',fill:true,tension:0.4,borderWidth:2,yAxisID:'y'},{label:'Flu Cases Reported',data:[800,900,850,1000,1200,2100,3800,6200,9100,11000,10500,12500],borderColor:'#9c27b0',fill:false,tension:0.4,borderWidth:2,borderDash:[5,5],yAxisID:'y1'}]},options:{responsive:true,plugins:{legend:{position:'top',labels:{boxWidth:12}}},scales:{x:{grid:{display:false}},y:{grid:{color:'#f0f3fb'},ticks:{callback:v=>(v/1000).toFixed(0)+'K'}},y1:{position:'right',grid:{display:false}}}}}); }

  // Age Chart
  const ageCtx = document.getElementById('ageChart')?.getContext('2d');
  if(ageCtx){ new Chart(ageCtx,{type:'bar',data:{labels:['0–17','18–35','36–50','51–65','65+'],datasets:[{label:'2024',data:[12,22,35,48,38],backgroundColor:'rgba(30,144,255,0.5)',borderRadius:4},{label:'2026',data:[14,28,39,52,42],backgroundColor:'rgba(30,144,255,0.9)',borderRadius:4}]},options:{responsive:true,plugins:{legend:{position:'top',labels:{boxWidth:12}}},scales:{x:{grid:{display:false}},y:{grid:{color:'#f0f3fb'}}}}}); }

  // Chronic Chart
  const chronicCtx = document.getElementById('chronicChart')?.getContext('2d');
  if(chronicCtx){ new Chart(chronicCtx,{type:'line',data:{labels:['2020','2021','2022','2023','2024','2025','2026'],datasets:[{label:'Diabetes',data:[100,108,118,124,135,148,162],borderColor:'#f44336',fill:false,tension:0.4,borderWidth:2},{label:'Hypertension',data:[100,104,109,115,122,130,138],borderColor:'#9c27b0',fill:false,tension:0.4,borderWidth:2},{label:'Cardiac',data:[100,103,107,111,116,121,127],borderColor:'#ff9800',fill:false,tension:0.4,borderWidth:2}]},options:{responsive:true,plugins:{legend:{position:'top',labels:{boxWidth:12}}},scales:{x:{grid:{display:false}},y:{grid:{color:'#f0f3fb'},ticks:{callback:v=>v+'%'}}}}}); }

  // Gender Chart
  const genderCtx = document.getElementById('genderChart')?.getContext('2d');
  if(genderCtx){ new Chart(genderCtx,{type:'doughnut',data:{labels:['Male','Female','Other'],datasets:[{data:[52,46,2],backgroundColor:['#1e90ff','#e91e63','#607d8b'],borderWidth:0,hoverOffset:8}]},options:{responsive:true,cutout:'60%',plugins:{legend:{position:'bottom',labels:{boxWidth:10,padding:12}}}}}); }

  // Leaflet Map
  const mapEl = document.getElementById('govMap');
  if (mapEl && typeof L !== 'undefined') {
    const indiaMap = L.map('govMap',{center:[22.5,82.5],zoom:5});
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors'}).addTo(indiaMap);
    const locations = [
      {lat:19.076,lng:72.877,name:'Mumbai, Maharashtra',info:'⚠️ Flu surge: +340% medicine sales',color:'#ff9800'},
      {lat:28.644,lng:77.216,name:'New Delhi',info:'🏪 8,210 pharmacies',color:'#1e90ff'},
      {lat:27.176,lng:78.008,name:'Agra, UP',info:'🚨 Fraud alert active',color:'#f44336'},
      {lat:13.084,lng:80.270,name:'Chennai, TN',info:'🏪 14,220 pharmacies',color:'#1e90ff'},
      {lat:9.982, lng:76.300,name:'Ernakulam, Kerala',info:'🏪 6 NPIN pharmacies connected',color:'#00c853'},
      {lat:10.016,lng:76.342,name:'Kakkanad, Ernakulam',info:'🏪 MedPlus Kakkanad — active',color:'#00c853'},
      {lat:10.100,lng:76.357,name:'Aluva, Ernakulam',info:'🏪 Jan Aushadhi 24/7',color:'#00c853'},
      {lat:12.971,lng:77.594,name:'Bengaluru, KA',info:'🏪 12,440 pharmacies',color:'#1e90ff'},
      {lat:22.572,lng:88.363,name:'Kolkata, WB',info:'🏪 11,180 pharmacies',color:'#1e90ff'},
      {lat:26.912,lng:75.787,name:'Jaipur, RJ',info:'✅ 9,650 pharmacies active',color:'#00c853'},
      {lat:21.144,lng:79.088,name:'Nagpur, MH',info:'⚠️ Dengue surge detected',color:'#ff9800'},
      {lat:25.594,lng:85.137,name:'Patna, BR',info:'⛔ Metformin shortage',color:'#9e9e9e'},
    ];
    locations.forEach(loc=>{
      const c=L.circleMarker([loc.lat,loc.lng],{radius:loc.color==='#00c853'?10:12,color:loc.color,fillColor:loc.color,fillOpacity:0.55,weight:2}).addTo(indiaMap);
      c.bindPopup(`<strong>${loc.name}</strong><br/>${loc.info}`);
    });
  }
}

// ── Real Live Sales Feed (from Supabase) ──
async function loadLiveSalesFeed() {
  const body = document.getElementById('salesTableBody');
  if(!body) return;
  try {
    const { data } = await sb
      .from('sales_transactions')
      .select('*, pharmacies(name, city, state)')
      .order('sold_at', { ascending: false })
      .limit(10);
    
    if (data && data.length > 0) {
      body.innerHTML = data.map(sale => renderSalesRow(sale)).join('');
    } else {
      body.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text-muted)">No sales data yet.</td></tr>';
    }
  } catch(e) {
    console.error('loadLiveSalesFeed error:', e);
  }
}

function renderSalesRow(sale) {
  const time = new Date(sale.sold_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const ph = sale.pharmacies || {};
  const isAlert = fraudMedicineList.some(f => sale.medicine_name?.toLowerCase().includes(f.medicine_name.toLowerCase()));
  
  return `<tr>
    <td>${time}</td>
    <td>${ph.name || 'Unknown Pharmacy'}</td>
    <td>${ph.city || ph.state || '—'}</td>
    <td>${sale.medicine_name}</td>
    <td><strong>${sale.quantity_sold}</strong></td>
    <td><span class="status-pill ${isAlert?'alert':'normal'}">${isAlert?'🚨 Flagged':'✅ Normal'}</span></td>
  </tr>`;
}

function subscribeToLiveSales() {
  try {
    sb.channel('live_sales_feed')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'sales_transactions' }, async (payload) => {
        const sale = payload.new;
        // Fetch pharmacy details for the new sale
        const { data: phData } = await sb.from('pharmacies').select('name, city, state').eq('id', sale.pharmacy_id).single();
        sale.pharmacies = phData || {};
        
        const body = document.getElementById('salesTableBody');
        if (body) {
          // Remove "no data" row if it exists
          if (body.querySelector('td[colspan]')) body.innerHTML = '';
          
          body.insertAdjacentHTML('afterbegin', renderSalesRow(sale));
          const all = body.querySelectorAll('tr');
          if(all.length > 10) all[all.length-1].remove(); // Keep only last 10
        }
      })
      .subscribe();
  } catch(e) { console.warn('Realtime sales subscription failed:', e); }
}

// ── Disease Watch List ──
const diseaseListEl = document.getElementById('diseaseList');
if(diseaseListEl){
  const diseases=[
    {name:'🦠 Influenza H3N2',trend:'↑ 340%',cls:'up'},{name:'🩺 Dengue Fever',trend:'↑ 85%',cls:'up'},
    {name:'💊 Type-2 Diabetes',trend:'↑ 28%',cls:'up'},{name:'❤️ Hypertension',trend:'↑ 15%',cls:'up'},
    {name:'🌿 Typhoid',trend:'— Stable',cls:'stable'},{name:'😮‍💨 Tuberculosis',trend:'↓ 12%',cls:'down'},
  ];
  diseaseListEl.innerHTML=diseases.map(d=>`<div class="dl-item"><span class="dl-name">${d.name}</span><span class="dl-trend ${d.cls}">${d.trend}</span></div>`).join('');
}

// ── Fraud list rendering for billing reference ──
function renderFraudListForBilling() { /* Used by pharmacy portal */ }

console.log('🏛️ NPIN Government Dashboard (Phase 2) loaded.');
