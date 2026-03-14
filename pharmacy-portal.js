// RxPilot / NPIN Pharmacy Portal — Supabase Frontend Logic
// Overwritten to integrate hrithu1 UI exactly with NPIN Supabase Backend

const SUPABASE_URL  = 'https://wkvxtsxwnlgdgzeuvnhx.supabase.co';
const SUPABASE_ANON = 'sb_publishable_OjlQwTTw7RjjdC3F-IKlkg_KMvDuV5x';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);

let PHARMACY_ID = null;
const DEMO_LICENSE = 'KL-EKM-002'; // Ananthapuri Medical for demo purposes

// ─── Init ────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
    updateClock();
    setInterval(updateClock, 1000);
    
    // Connect to Supabase and get Pharmacy ID
    try {
        const { data: pharma } = await sb
            .from('pharmacies')
            .select('*')
            .eq('license_no', DEMO_LICENSE)
            .single();
            
        if (pharma) {
            PHARMACY_ID = pharma.id;
            document.getElementById('db-status-dot').className = 'status-dot online';
            document.getElementById('db-status-text').textContent = 'Connected to NPIN (' + pharma.name + ')';
            
            // Initial loads
            loadDashboard();
        } else {
            throw new Error('Pharmacy not found in NPIN database.');
        }
    } catch (e) {
        console.error('Connection error:', e);
        document.getElementById('db-status-dot').className = 'status-dot offline';
        document.getElementById('db-status-text').textContent = 'NPIN Disconnected';
        showToast('Failed to connect to NPIN Database.', 'error');
    }

    // greeting
    const h = new Date().getHours();
    const el = document.getElementById('greeting-time');
    if (el) el.textContent = h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening';
    
    // confirm button logic
    const cy = document.getElementById('confirm-yes');
    if (cy) cy.addEventListener('click', () => { closeConfirm(); if (window.confirmCallback) window.confirmCallback(); });
});

function updateClock() {
    const now = new Date();
    const d = document.getElementById('topbar-date');
    const t = document.getElementById('topbar-time');
    if (d) d.textContent = now.toLocaleDateString('en-IN', { weekday:'short', year:'numeric', month:'short', day:'numeric' });
    if (t) t.textContent = now.toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit', second:'2-digit' });
}

// ─── Navigation ──────────────────────────────────────────
function showPage(id, navEl) {
    document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    
    const pg = document.getElementById(`page-${id}`);
    if (pg) pg.classList.remove('hidden');
    if (navEl) navEl.classList.add('active');
    
    const titleEl = document.getElementById('page-title');
    if (titleEl) titleEl.textContent = navEl ? navEl.textContent.trim() : id;
    
    if (window.innerWidth <= 768) document.getElementById('sidebar').classList.remove('open');
    
    if (!PHARMACY_ID) {
        showToast('Connecting to NPIN...', 'warn');
        return;
    }
    
    switch (id) {
        case 'dashboard':    loadDashboard(); break;
        case 'inventory':    loadInventory(); break;
        case 'expiry':       loadExpiring(90, document.querySelector('.filter-pill-bar .pill')); break;
        case 'lowstock':     loadLowStock(); break;
        case 'reminders':    loadReminders(); break;
        case 'patients':     loadPatients(); break;
        case 'add-reminder': populateRemindersForm(); break;
        case 'sell':         initSellPage(); break;
    }
}

function toggleSidebar() { document.getElementById('sidebar').classList.toggle('open'); }

// ─── Dashboard ───────────────────────────────────────────
async function loadDashboard() {
    if (!PHARMACY_ID) return;
    try {
        // 1. Total Medicines & Low stock
        const { data: inv } = await sb
            .from('inventory')
            .select(`quantity, medicine_id, medicines (name, brand, reorder_level)`)
            .eq('pharmacy_id', PHARMACY_ID);
            
        let totalVal = 0;
        let lowStockCount = 0;
        const lowStockItems = [];
        
        if (inv) {
            setEl('stat-total', inv.length);
            inv.forEach(item => {
                const reorder = item.medicines?.reorder_level || 50;
                if (item.quantity <= reorder) {
                    lowStockCount++;
                    lowStockItems.push(item);
                }
            });
            setEl('stat-lowstock', lowStockCount);
            const lb = document.getElementById('lowstock-badge');
            if (lb) { lb.textContent = lowStockCount; lb.style.display = lowStockCount > 0 ? '' : 'none'; }
            
            lowStockItems.sort((a,b) => a.quantity - b.quantity);
            setTbody('dash-lowstock', lowStockItems.length
                ? lowStockItems.slice(0,5).map(m => `<tr><td><strong>${esc(m.medicines?.name)}</strong></td><td><span class="badge b-rose">${m.quantity}</span></td><td><span class="badge b-cyan">Restock</span></td></tr>`)
                : ['<tr><td colspan="3" class="tc">✅ All stocked</td></tr>']);
        }

        // 2. Today's Revenue
        const today = new Date();
        today.setHours(0,0,0,0);
        const { data: sales } = await sb
            .from('sales_transactions')
            .select('total_amount, medicine_name, quantity_sold')
            .eq('pharmacy_id', PHARMACY_ID)
            .gte('sold_at', today.toISOString());
            
        if (sales) {
            const revenue = sales.reduce((sum, s) => sum + Number(s.total_amount || 0), 0);
            setEl('stat-revenue', '₹' + revenue.toFixed(0));
            
            // Top selling calculation
            const salesMap = {};
            sales.forEach(s => {
                if(!salesMap[s.medicine_name]) salesMap[s.medicine_name] = {q:0, amt:0};
                salesMap[s.medicine_name].q += s.quantity_sold;
                salesMap[s.medicine_name].amt += Number(s.total_amount);
            });
            const topS = Object.entries(salesMap).sort((a,b) => b[1].q - a[1].q).slice(0,5);
            setTbody('dash-topselling', topS.length
                ? topS.map((s,i) => `<tr><td><span class="badge ${i<3?'b-indigo':'b-gray'}">#${i+1}</span></td><td>${esc(s[0])}</td><td>${s[1].q}</td><td>₹${s[1].amt.toFixed(0)}</td></tr>`)
                : ['<tr><td colspan="4" class="tc">No sales today</td></tr>']);
        }

        // Citizens (Patients)
        const { count: patCount } = await sb.from('citizens').select('*', { count: 'exact', head: true });
        setEl('stat-patients', patCount || 0);

    } catch(e) { console.error('Dashboard Error:', e); }
}

// ─── Inventory ───────────────────────────────────────────
let allInventory = [];
async function loadInventory() {
    setTbody('inventory-body', ['<tr><td colspan="9" class="tc">Loading NPIN Inventory…</td></tr>']);
    try {
        const { data, error } = await sb
            .from('inventory')
            .select(`
                id, medicine_id, quantity, batch_no, expiry_date, selling_price,
                medicines (name, generic_name, category, brand)
            `)
            .eq('pharmacy_id', PHARMACY_ID)
            .order('quantity', { ascending: false });
            
        if (error) throw error;
        allInventory = data || [];
        renderInventory(allInventory);
    } catch(e) { setTbody('inventory-body', ['<tr><td colspan="9" class="tc">⚠ Error: '+e.message+'</td></tr>']); }
}

function renderInventory(invList) {
    setTbody('inventory-body', invList.length
        ? invList.map(item => {
            const m = item.medicines || {};
            // Mock days to expiry since Supabase might not return it directly
            const d = item.expiry_date ? Math.floor((new Date(item.expiry_date) - new Date()) / 86400000) : 999;
            const status = d < 0 ? '<span class="badge b-rose">Expired</span>'
                : item.quantity === 0 ? '<span class="badge b-rose">Out of Stock</span>'
                : item.quantity <= 50 ? '<span class="badge b-amber">Low Stock</span>'
                : d <= 30 ? '<span class="badge b-amber">Near Expiry</span>'
                : '<span class="badge b-green">OK</span>';
                
            return `<tr>
                <td><strong>${esc(m.name)}</strong></td>
                <td>${esc(m.generic_name||'—')}</td>
                <td>${esc(m.category||'—')}</td>
                <td style="font-family:monospace;font-size:.75rem">${esc(item.batch_no || 'N/A')}</td>
                <td>${item.quantity}</td>
                <td>₹${parseFloat(item.selling_price || 0).toFixed(2)}</td>
                <td>${item.expiry_date || '—'}</td>
                <td>${status}</td>
                <td><div class="actions-cell">
                    <button class="btn-tbl btn-del" onclick="confirmDelete('inventory', '${item.id}', '${esc(m.name)}')">🗑 Drop</button>
                </div></td></tr>`;
        })
        : ['<tr><td colspan="9" class="tc">No inventory found</td></tr>']);
}

function filterInventoryTable(q) {
    const f = q.toLowerCase();
    renderInventory(allInventory.filter(item => {
        const m = item.medicines || {};
        return (m.name||'').toLowerCase().includes(f) || 
               (m.generic_name||'').toLowerCase().includes(f) ||
               (item.batch_no||'').toLowerCase().includes(f);
    }));
}

// ─── Add Stock / Medicine ─────────────────────────────────
async function addMedicine(e) {
    e.preventDefault();
    const btn = document.getElementById('add-medicine-btn');
    btn.disabled = true; btn.textContent = 'Syncing...';
    setFeedback('med-feedback', 'hidden', '');

    try {
        // 1. Insert into medicines (Master Catalogue)
        const medName = val('f-name');
        const { data: newMed, error: medErr } = await sb
            .from('medicines')
            .insert({
                name: medName,
                generic_name: val('f-generic'),
                category: val('f-category'),
                manufacturer: val('f-description') || 'Various',
                price_mrp: +val('f-price'),
                prescription_req: document.getElementById('f-prescription')?.checked || false
            })
            .select().single();

        if (medErr) throw medErr;

        // 2. Insert into inventory for this pharmacy
        const { error: invErr } = await sb
            .from('inventory')
            .insert({
                pharmacy_id: PHARMACY_ID,
                medicine_id: newMed.id,
                quantity: +val('f-quantity'),
                batch_no: val('f-batch'),
                expiry_date: val('f-expiry') || null,
                selling_price: +val('f-price'),
                reorder_level: +val('f-reorder-level') || 20,
                reorder_quantity: +val('f-reorder-qty') || 50
            });

        if (invErr) throw invErr;

        setFeedback('med-feedback', 'success', `✅ "${medName}" added to Master NPIN Catalogue and your Inventory!`);
        document.getElementById('add-medicine-form').reset();
        showToast('Stock synced to NPIN!', 'success');
        
    } catch(err) { 
        console.error(err);
        setFeedback('med-feedback', 'error', '❌ ' + (err.message || 'Error adding medicine')); 
    } finally { 
        btn.disabled = false; btn.textContent = '➕ Save to Inventory'; 
    }
}

// ─── Expiry Alerts ────────────────────────────────────────
async function loadExpiring(days, btn) {
    if (!PHARMACY_ID) return;
    document.querySelectorAll('.filter-pill-bar .pill').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    setTbody('expiry-body', ['<tr><td colspan="7" class="tc">Loading NPIN Database…</td></tr>']);
    
    try {
        const thresholdDate = new Date();
        thresholdDate.setDate(thresholdDate.getDate() + days);
        const { data, error } = await sb
            .from('inventory')
            .select(`quantity, batch_no, expiry_date, medicines (name, generic_name)`)
            .eq('pharmacy_id', PHARMACY_ID)
            .lte('expiry_date', thresholdDate.toISOString().split('T')[0])
            .order('expiry_date', {ascending: true});
            
        if (error) throw error;
        
        setTbody('expiry-body', data?.length
            ? data.map(item => {
                const daysLeft = Math.floor((new Date(item.expiry_date) - new Date()) / 86400000);
                return `<tr>
                <td><strong>${esc(item.medicines?.name)}</strong></td>
                <td>${esc(item.medicines?.generic_name||'—')}</td>
                <td style="font-family:monospace;font-size:.75rem">${esc(item.batch_no||'—')}</td>
                <td>${item.quantity}</td><td>${item.expiry_date}</td>
                <td>${daysLeft}d</td><td>${expiryBadge(daysLeft)}</td></tr>`;
            })
            : [`<tr><td colspan="7" class="tc">✅ Nothing expiring in ${days} days</td></tr>`]);
    } catch { setTbody('expiry-body', ['<tr><td colspan="7" class="tc">⚠ Error</td></tr>']); }
}

function expiryBadge(d) {
    if (d < 0)   return '<span class="badge b-rose">Expired</span>';
    if (d <= 7)  return `<span class="badge b-rose">${d}d ⚠</span>`;
    if (d <= 30) return `<span class="badge b-amber">${d}d</span>`;
    return `<span class="badge b-green">${d}d</span>`;
}

// ─── Low Stock ───────────────────────────────────────────
async function loadLowStock() {
    setTbody('lowstock-body', ['<tr><td colspan="6" class="tc">Loading NPIN Alerts…</td></tr>']);
    try {
        const { data, error } = await sb
            .from('inventory')
            .select(`quantity, reorder_level, reorder_quantity, medicines (name, category)`)
            .eq('pharmacy_id', PHARMACY_ID)
            .lte('quantity', 50)
            .order('quantity', {ascending: true});
            
        if (error) throw error;
        
        setTbody('lowstock-body', data?.length
            ? data.map(item => `<tr>
                <td><strong>${esc(item.medicines?.name)}</strong></td>
                <td>${esc(item.medicines?.category||'—')}</td>
                <td><span class="badge ${item.quantity===0?'b-rose':'b-amber'}">${item.quantity}</span></td>
                <td>${item.reorder_level || 50}</td>
                <td><span class="badge b-cyan">📦 ${item.reorder_quantity || 50}</span></td>
                <td>Standard Supplier</td></tr>`)
            : ['<tr><td colspan="6" class="tc">✅ All adequately stocked</td></tr>']);
    } catch { setTbody('lowstock-body', ['<tr><td colspan="6" class="tc">⚠ Server offline</td></tr>']); }
}


// ─── Patients (Citizens) ──────────────────────────────────
let allPatients = [];
async function loadPatients() {
    setTbody('patients-body', ['<tr><td colspan="8" class="tc">Syncing NPIN Citizens…</td></tr>']);
    try {
        const { data, error } = await sb.from('citizens').select('*').order('created_at', {ascending: false});
        if (error) throw error;
        allPatients = data || [];
        renderPatients(allPatients);
    } catch { setTbody('patients-body', ['<tr><td colspan="8" class="tc">⚠ Server offline</td></tr>']); }
}

function renderPatients(pts) {
    setTbody('patients-body', pts.length
        ? pts.map(p => `<tr>
            <td><strong>${esc(p.name)}</strong></td>
            <td>${esc(p.mobile||'—')}</td>
            <td>${esc(p.email||'—')}</td>
            <td>${esc(p.city||'—')}</td>
            <td><span class="badge b-gray">None listed</span></td>
            <td>—</td>
            <td>${new Date(p.created_at).toLocaleDateString()}</td>
            <td><div class="actions-cell">
                <button class="btn-tbl btn-del" onclick="confirmDelete('patient','${p.id}','${esc(p.name)}')">🗑 Rm</button>
            </div></td></tr>`)
        : ['<tr><td colspan="8" class="tc">No patients found</td></tr>']);
}

function filterPatientTable(q) {
    const f = q.toLowerCase();
    renderPatients(allPatients.filter(p =>
        (p.name||'').toLowerCase().includes(f) || (p.mobile||'').includes(f) || (p.city||'').toLowerCase().includes(f)));
}

async function addPatient(e) {
    e.preventDefault();
    const btn = document.getElementById('add-patient-btn');
    btn.disabled = true; btn.textContent = 'Syncing…';
    setFeedback('patient-feedback', 'hidden', '');
    try {
        const { error } = await sb.from('citizens').insert({
            name: val('p-name'), mobile: val('p-phone'), email: val('p-email'), city: val('p-chronic') // hijacking chronic for city demo
        });
        if (error) throw error;
        setFeedback('patient-feedback', 'success', `✅ Patient registered to NPIN!`); 
        document.getElementById('add-patient-form').reset(); 
        showToast('Registered!', 'success');
    } catch(err) { setFeedback('patient-feedback', 'error', '❌ ' + err.message); }
    finally { btn.disabled = false; btn.textContent = '👤 Add Patient'; }
}

// ─── Reminders ───────────────────────────────────────────
async function loadReminders() {
    setTbody('reminders-body', ['<tr><td colspan="8" class="tc">Loading NPIN Reminders…</td></tr>']);
    try {
        const { data, error } = await sb
            .from('reminders')
            .select(`id, last_purchase_date, next_refill_date, supply_days, citizens (name, mobile), medicines (name, category)`)
            .eq('pharmacy_id', PHARMACY_ID)
            .order('next_refill_date', { ascending: true });
            
        if (error) throw error;
        setTbody('reminders-body', data?.length
            ? data.map(rm => {
                const daysOverdue = Math.floor((new Date() - new Date(rm.next_refill_date)) / 86400000);
                return `<tr>
                <td><strong>${esc(rm.citizens?.name)}</strong></td>
                <td>${esc(rm.citizens?.mobile||'—')}</td>
                <td>${esc(rm.medicines?.name)}</td>
                <td>${esc(rm.medicines?.category||'—')}</td>
                <td>${rm.last_purchase_date||'—'}</td>
                <td>${rm.next_refill_date||'—'}</td>
                <td>${daysOverdue>0?`<span class="badge b-rose">⚠ ${daysOverdue}d overdue</span>`:daysOverdue<-14?`<span class="badge b-green">On track</span>`:`<span class="badge b-amber">Due soon</span>`}</td>
                <td><button class="btn-tbl btn-del" onclick="deleteReminder('${rm.id}')">Remove</button></td></tr>`;
            })
            : ['<tr><td colspan="8" class="tc">No reminders set up</td></tr>']);
    } catch (e) {
        setTbody('reminders-body', ['<tr><td colspan="8" class="tc">⚠ Error: '+e.message+'</td></tr>']);
    }
}

async function deleteReminder(id) {
    try { 
        await sb.from('reminders').delete().eq('id', id);
        showToast('Reminder removed.', 'success'); 
        loadReminders(); 
    } catch(e) { showToast(e.message, 'error'); }
}

async function populateRemindersForm() {
    try {
        const { data: pts } = await sb.from('citizens').select('id, name, mobile');
        const { data: meds } = await sb.from('inventory').select('medicine_id, medicines(name)').eq('pharmacy_id', PHARMACY_ID);
        
        const ps = document.getElementById('r-patient');
        const ms = document.getElementById('r-medicine');
        if (ps && pts) ps.innerHTML = '<option value="">Select Patient…</option>' + pts.map(p => `<option value="${p.id}">${esc(p.name)}${p.mobile?` — ${p.mobile}`:''}</option>`).join('');
        
        // Remove duplicates if any
        const uniqueMeds = Array.from(new Set(meds.map(m => m.medicine_id)))
                               .map(id => meds.find(m => m.medicine_id === id));
        if (ms && meds) ms.innerHTML = '<option value="">Select Medicine…</option>' + uniqueMeds.map(m => `<option value="${m.medicine_id}">${esc(m.medicines?.name)}</option>`).join('');
    } catch(e) { console.error(e); }
}

async function addReminder(e) {
    e.preventDefault();
    const btn = document.getElementById('add-reminder-btn');
    btn.disabled = true; btn.textContent = 'Syncing...';
    setFeedback('reminder-feedback', 'hidden', '');
    try {
        const lastPurch = new Date(val('r-date'));
        const nextRefill = new Date(lastPurch);
        nextRefill.setDate(lastPurch.getDate() + (+val('r-supply')));

        const { error } = await sb.from('reminders').insert({
            pharmacy_id: PHARMACY_ID,
            patient_id: val('r-patient'),
            medicine_id: val('r-medicine'),
            last_purchase_date: val('r-date'),
            supply_days: +val('r-supply'),
            next_refill_date: nextRefill.toISOString().split('T')[0]
        });
        if (error) throw error;
        
        setFeedback('reminder-feedback', 'success', '✅ Reminder set in NPIN!'); 
        document.getElementById('add-reminder-form').reset(); 
        showToast('Reminder added!', 'success');
    } catch(err) { setFeedback('reminder-feedback', 'error', '❌ ' + err.message); }
    finally { btn.disabled = false; btn.textContent = '🔔 Set Reminder'; }
}

// ─── Chatbot ─────────────────────────────────────────────
function toggleChat() { document.getElementById('chat-widget').classList.toggle('hidden'); }

async function sendMessage() {
    const inp = document.getElementById('chat-input');
    const msg = inp.value.trim();
    if (!msg) return;
    appendMsg(msg, 'user'); inp.value = '';
    const typId = showTyping();
    try {
        // Calling original API if the user runs the original Node backend
        // This preserves the exact hrithu1 Gemini function if `npm start` is used 
        const r = await fetch('http://localhost:3000/api/chat', { 
            method: 'POST', 
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ message: msg })
        }).then(res => res.json());
        
        removeTyping(typId);
        appendMsg(r.response || 'Sorry, no response from AI Server.', 'bot');
    } catch { removeTyping(typId); appendMsg('⚠ Cannot connect to AI server. Ensure `server.js` from hrithu1 is running.', 'bot'); }
}

function sendQuickReply(t) { document.getElementById('chat-input').value = t; sendMessage(); }

function appendMsg(text, sender) {
    const c = document.getElementById('chat-messages');
    const d = document.createElement('div');
    d.className = `chat-msg ${sender}`;
    const b = document.createElement('div');
    b.className = 'msg-bubble';
    b.innerHTML = text.replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/\*(.*?)\*/g,'<em>$1</em>').replace(/\n/g,'<br>');
    d.appendChild(b); c.appendChild(d); c.scrollTop = c.scrollHeight;
}

function showTyping() {
    const c = document.getElementById('chat-messages');
    const id = 'typ' + Date.now();
    const d = document.createElement('div');
    d.className = 'chat-msg bot'; d.id = id;
    d.innerHTML = '<div class="typing-bubble"><div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div></div>';
    c.appendChild(d); c.scrollTop = c.scrollHeight; return id;
}
function removeTyping(id) { const el = document.getElementById(id); if (el) el.remove(); }

// ─── Sell Medicine / POS ──────────────────────────────────
let sellInventoryCache = [];
let allFraudMedicines = [];

async function initSellPage() {
    if (!PHARMACY_ID) return;
    try {
        // Fetch inventory joined with medicines
        const { data: inv } = await sb
            .from('inventory')
            .select(`id, quantity, selling_price, expiry_date, medicine_id, medicines (name, brand, requires_prescription)`)
            .eq('pharmacy_id', PHARMACY_ID)
            .gt('quantity', 0); // only instock
            
        sellInventoryCache = inv || [];
        
        const dl = document.getElementById('sell-med-list');
        if (dl) {
            dl.innerHTML = sellInventoryCache.map(i =>
                `<option data-inv-id="${i.id}" data-med-id="${i.medicine_id}" data-price="${i.selling_price}" data-qty="${i.quantity}" value="${i.medicines?.name}">`
            ).join('');
        }
        
        // Fetch fraud list for live checking
        const { data: fraud } = await sb.from('fraud_medicines').select('id, medicine_name').eq('active', true);
        allFraudMedicines = fraud || [];
        
        // Load Citizens for patient dropdown
        const { data: cits } = await sb.from('citizens').select('id, name, mobile');
        const ps = document.getElementById('s-patient');
        if (ps && cits) {
            ps.innerHTML = '<option value="">Walk-in customer</option>' +
                cits.map(c => `<option value="${c.id}">${esc(c.name)} ${c.mobile ? '— '+c.mobile : ''}</option>`).join('');
        }
        
        loadTodaySales();
    } catch(e) { console.error('initSellPage:', e); }
}

function onSellMedInput(typed) {
    const match = sellInventoryCache.find(i => i.medicines?.name === typed);
    const preview = document.getElementById('sell-preview');
    const inner   = document.getElementById('sell-preview-inner');
    const hidId   = document.getElementById('s-med-id');
    const priceEl = document.getElementById('s-price');

    if (match) {
        hidId.value   = match.id; // strictly passing inventory ID to update it later
        hidId.dataset.medId = match.medicine_id;
        hidId.dataset.medName = match.medicines?.name;
        
        priceEl.value = parseFloat(match.selling_price || 0).toFixed(2);
        
        // Fraud Check UI Warning
        const isFraud = allFraudMedicines.some(f => f.medicine_name.toLowerCase() === match.medicines?.name.toLowerCase());
        
        inner.innerHTML = `
            <div class="sell-preview-grid">
                <div><span class="sell-label">In Stock</span>
                     <span class="sell-val c-green">${match.quantity} Units</span></div>
                <div><span class="sell-label">Needs Rx</span>
                     <span class="sell-val">${match.medicines?.requires_prescription ? '⚕️ Yes' : 'No'}</span></div>
            </div>
            ${isFraud ? '<div class="sell-warn" style="background:var(--rose-100);color:var(--rose-700);border:1px solid var(--rose-500);margin-top:10px;">🚨 <strong>FRAUD ALERT:</strong> This medicine is flagged by Gov authorities. Processing will generate a live alert.</div>' : ''}
        `;
        preview.style.display = 'block';
        updateSellTotal();
    } else {
        hidId.value = '';
        preview.style.display = 'none';
        document.getElementById('sell-total-row').style.display = 'none';
    }
}

function updateSellTotal() {
    const qty   = parseFloat(document.getElementById('s-qty').value) || 0;
    const price = parseFloat(document.getElementById('s-price').value) || 0;
    const row   = document.getElementById('sell-total-row');
    const val   = document.getElementById('sell-total-val');
    if (qty > 0 && price > 0) {
        row.style.display = 'flex';
        val.textContent = '₹' + (qty * price).toFixed(2);
    } else {
        row.style.display = 'none';
    }
}

async function recordSale(e) {
    e.preventDefault();
    const btn = document.getElementById('sell-btn');
    const invId = val('s-med-id');
    const medId = document.getElementById('s-med-id').dataset.medId;
    const medName = document.getElementById('s-med-id').dataset.medName;
    
    if (!invId) { setFeedback('sell-feedback', 'error', '❌ Please select a valid medicine.'); return; }
    
    const qtySold = parseInt(val('s-qty'));
    const price = parseFloat(val('s-price'));
    const totalAmt = qtySold * price;

    btn.disabled = true; btn.textContent = 'Executing NPIN Transaction…';
    setFeedback('sell-feedback', 'hidden', '');

    try {
        // 1. Verify sufficient stock
        const matchItem = sellInventoryCache.find(i => i.id === invId);
        if (!matchItem || matchItem.quantity < qtySold) {
            throw new Error(`Insufficient stock. Only ${matchItem?.quantity} available.`);
        }

        // 2. Insert into sales_transactions
        const { data: saleData, error: saleErr } = await sb
            .from('sales_transactions')
            .insert({
                pharmacy_id: PHARMACY_ID,
                medicine_id: medId,
                medicine_name: medName,
                quantity_sold: qtySold,
                selling_price: price,
                total_amount: totalAmt,
                prescribed: document.getElementById('s-prescription')?.checked || false
            })
            .select().single();

        if (saleErr) throw saleErr;

        // 3. Update inventory (decrement)
        const { error: invErr } = await sb
            .from('inventory')
            .update({ quantity: matchItem.quantity - qtySold, last_updated: new Date().toISOString() })
            .eq('id', invId);

        if (invErr) throw invErr;

        // 4. Checking Fraud Trigger
        const fraudRecord = allFraudMedicines.find(f => f.medicine_name.toLowerCase() === medName.toLowerCase());
        if (fraudRecord) {
            // Log interaction with Gov Database immediately
            const { error: fraudErr } = await sb
                .from('fraud_alerts')
                .insert({
                    pharmacy_id: PHARMACY_ID,
                    pharmacy_name: document.getElementById('db-status-text').textContent.replace('Connected to NPIN (','').replace(')',''),
                    medicine_name: medName,
                    fraud_medicine_id: fraudRecord.id,
                    transaction_id: saleData.id,
                    quantity_sold: qtySold,
                    notes: `System detected sale of restricted item matching federal DB list.`
                });
            if (!fraudErr) {
                showToast('🚨 TRANSACTION FLAGGED & AUDITED BY NPIN', 'error');
            }
        } else {
            showToast('Transaction Sync Complete.', 'success');
        }

        setFeedback('sell-feedback', 'success', `✅ Sale logged and synced. Total: ₹${totalAmt.toFixed(2)}`);
        initSellPage(); // Refresh counts
        
    } catch(err) {
        setFeedback('sell-feedback', 'error', '❌ ' + (err.message || 'Transaction failed'));
    } finally {
        btn.disabled = false; btn.textContent = '🛒 Record Sale';
    }
}

function resetSellForm() {
    document.getElementById('sell-form').reset();
    document.getElementById('s-med-id').value = '';
    document.getElementById('sell-preview').style.display = 'none';
    document.getElementById('sell-total-row').style.display = 'none';
    setFeedback('sell-feedback', 'hidden', '');
}

async function loadTodaySales() {
    setTbody('today-sales-body', ['<tr><td colspan="6" class="tc">Fetching NPIN Ledger…</td></tr>']);
    try {
        const today = new Date();
        today.setHours(0,0,0,0);
        
        const { data: sales, error } = await sb
            .from('sales_transactions')
            .select('*')
            .eq('pharmacy_id', PHARMACY_ID)
            .gte('sold_at', today.toISOString())
            .order('sold_at', {ascending: false});
            
        if (error) throw error;

        let total = 0;
        setTbody('today-sales-body', sales.length
            ? sales.map(s => {
                total += parseFloat(s.total_amount || 0);
                const t = new Date(s.sold_at).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});
                return `<tr>
                    <td><strong>${esc(s.medicine_name)}</strong></td>
                    <td>${s.quantity_sold}</td>
                    <td>₹${parseFloat(s.selling_price).toFixed(2)}</td>
                    <td><strong>₹${parseFloat(s.total_amount).toFixed(2)}</strong></td>
                    <td>${esc(s.customer_gender||'—')}</td>
                    <td>${t}</td></tr>`;
            })
            : ['<tr><td colspan="6" class="tc muted">No transactions today</td></tr>']);
        setEl('today-revenue', '₹' + total.toFixed(2));
    } catch { setTbody('today-sales-body', ['<tr><td colspan="6" class="tc">⚠ Could not load</td></tr>']); }
}

// ─── Delete Common ────────────────────────────────────────
function confirmDelete(type, id, name) {
    document.getElementById('confirm-title').textContent = `Drop Record?`;
    document.getElementById('confirm-msg').textContent   = `"${name}" will be removed from your local inventory.`;
    document.getElementById('confirm-modal').classList.remove('hidden');
    window.confirmCallback = async () => {
        try {
            const table = type === 'inventory' ? 'inventory' : 'citizens';
            const { error } = await sb.from(table).delete().eq('id', id);
            if (error) throw error;
            
            showToast(`Deleted "${name}".`, 'success'); 
            type === 'inventory' ? loadInventory() : loadPatients(); 
        } catch(e) { showToast(e.message, 'error'); }
    };
}
function closeConfirm() { document.getElementById('confirm-modal').classList.add('hidden'); window.confirmCallback = null; }

// ─── Helpers ─────────────────────────────────────────────
let _toastTimer = null;
function showToast(msg, type='success') {
    const t = document.getElementById('toast');
    if(!t) return;
    t.textContent = msg; t.className = `toast ${type}`;
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => { t.className = 'toast hidden'; }, 3200);
}

function val(id) { const el = document.getElementById(id); return el ? el.value : ''; }
function setVal(id, v) { const el = document.getElementById(id); if (el) el.value = v ?? ''; }
function setEl(id, v) { const el = document.getElementById(id); if (el) el.textContent = v; }
function setTbody(id, rows) { const el = document.getElementById(id); if (el) el.innerHTML = rows.join(''); }
function setFeedback(id, type, msg) {
    const el = document.getElementById(id);
    if (!el) return;
    if (type === 'hidden') { el.className = 'form-feedback hidden'; return; }
    el.className = `form-feedback ${type}`; el.textContent = msg;
}
function esc(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

window.showPage = showPage;
window.toggleSidebar = toggleSidebar;
window.addMedicine = addMedicine;
window.addPatient = addPatient;
window.filterInventoryTable = filterInventoryTable;
window.filterPatientTable = filterPatientTable;
window.confirmDelete = confirmDelete;
window.closeConfirm = closeConfirm;
window.initSellPage = initSellPage;
window.onSellMedInput = onSellMedInput;
window.updateSellTotal = updateSellTotal;
window.recordSale = recordSale;
window.resetSellForm = resetSellForm;
window.loadTodaySales = loadTodaySales;
window.loadExpiring = loadExpiring;
window.loadReminders = loadReminders;
window.deleteReminder = deleteReminder;
window.populateRemindersForm = populateRemindersForm;
window.addReminder = addReminder;
window.toggleChat = toggleChat;
window.sendMessage = sendMessage;
window.sendQuickReply = sendQuickReply;
