/* ===========================
   NPIN — Login JavaScript
   3-portal: Government, Pharmacy, Citizen
   =========================== */

// ── Show/hide password ──
function togglePass(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  if (input.type === 'password') {
    input.type = 'text'; btn.textContent = '🙈';
  } else {
    input.type = 'password'; btn.textContent = '👁️';
  }
}

// ── Toast Notification ──
function showToast(msg, type = 'info', duration = 3000) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.className = `toast show ${type}`;
  setTimeout(() => { t.className = 'toast'; }, duration);
}

// ── Handle Login (all 3 portals) ──
function handleLogin(e, type) {
  e.preventDefault();

  const redirectMap = {
    gov:      'gov-dashboard.html',
    pharmacy: 'pharmacy-portal.html',
    citizen:  'citizen-portal.html',
  };

  const emailMap  = { gov: 'govEmail',      pharmacy: 'pharmacyEmail', citizen: 'citizenEmail' };
  const passMap   = { gov: 'govPass',       pharmacy: 'pharmacyPass',  citizen: 'citizenPass'  };
  const submitMap = { gov: 'govSubmit',     pharmacy: 'pharmacySubmit',citizen: 'citizenSubmit' };

  const email = document.getElementById(emailMap[type])?.value?.trim();
  const pass  = document.getElementById(passMap[type])?.value?.trim();

  if (!email || !pass) {
    showToast('⚠️ Please enter your email and password.', 'warning');
    return;
  }

  if (email.length < 4 || pass.length < 4) {
    showToast('❌ Credentials too short. Please check and retry.', 'error');
    return;
  }

  // Update button state
  const submitEl = document.getElementById(submitMap[type]);
  const btnText  = submitEl?.querySelector('.btn-text');
  const btnLoad  = submitEl?.querySelector('.btn-loader');
  if (submitEl) submitEl.disabled = true;
  if (btnText)  btnText.classList.add('hidden');
  if (btnLoad)  btnLoad.classList.remove('hidden');

  const label = { gov: 'Government', pharmacy: 'Pharmacy', citizen: 'Citizen' }[type];
  showToast(`🔐 Verifying ${label} credentials...`, 'info', 2000);

  setTimeout(() => {
    window.location.href = redirectMap[type];
  }, 1600);
}
