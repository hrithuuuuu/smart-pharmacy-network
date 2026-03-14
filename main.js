/* ===========================
   NPIN — Global JavaScript
   =========================== */

// ── Navbar scroll effect ──
const navbar = document.getElementById('navbar');
const scrollTopBtn = document.getElementById('scrollTop');

window.addEventListener('scroll', () => {
  const y = window.scrollY;
  if (navbar) {
    navbar.classList.toggle('scrolled', y > 50);
  }
  if (scrollTopBtn) {
    scrollTopBtn.classList.toggle('visible', y > 400);
  }
});

// ── Hamburger menu ──
function toggleMenu() {
  const links = document.getElementById('navLinks');
  const ham = document.getElementById('hamburger');
  if (links) links.classList.toggle('open');
  if (ham) ham.classList.toggle('open');
}

// Close menu on link click
document.querySelectorAll('.navbar-links a').forEach(link => {
  link.addEventListener('click', () => {
    const links = document.getElementById('navLinks');
    if (links) links.classList.remove('open');
  });
});

// ── Animated Stats Counter ──
function animateCounter(el, target, duration = 2000) {
  const start = performance.now();
  const startVal = 0;

  function update(now) {
    const elapsed = now - start;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
    const current = Math.floor(startVal + (target - startVal) * eased);
    el.textContent = current.toLocaleString('en-IN');
    if (progress < 1) requestAnimationFrame(update);
    else el.textContent = target.toLocaleString('en-IN');
  }

  requestAnimationFrame(update);
}

// Intersection Observer for stats
const statNums = document.querySelectorAll('.stat-num[data-target]');
if (statNums.length > 0) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const el = entry.target;
        const target = parseInt(el.dataset.target);
        animateCounter(el, target);
        observer.unobserve(el);
      }
    });
  }, { threshold: 0.5 });

  statNums.forEach(el => observer.observe(el));
}

// ── Tab Switcher (Features Section) ──
function switchTab(role) {
  const tabs = document.querySelectorAll('.tab-btn');
  const contents = document.querySelectorAll('.tab-content');

  tabs.forEach(btn => btn.classList.remove('active'));
  contents.forEach(c => c.classList.add('hidden'));

  const activeBtn = document.querySelector(`.tab-btn[onclick*="${role}"]`);
  const activeContent = document.getElementById(`tab-${role}`);

  if (activeBtn) activeBtn.classList.add('active');
  if (activeContent) activeContent.classList.remove('hidden');
}

// ── Smooth scroll for anchor links ──
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', function(e) {
    const target = document.querySelector(this.getAttribute('href'));
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
});

// ── Hero preview live counter animation ──
const heroCounters = [
  { id: 'p1', base: 121847, delta: 1 },
  { id: 'p2', base: 36, delta: 0 },
  { id: 'p3', base: 489200, delta: 3 }
];

heroCounters.forEach(({ id, base, delta }) => {
  const el = document.getElementById(id);
  if (!el || delta === 0) return;
  let val = base;
  setInterval(() => {
    val += delta;
    el.textContent = val.toLocaleString('en-IN');
  }, 3000);
});

// ── Preload page redirect after login ──
// (handled in login.js)

console.log('🇮🇳 NPIN — National Pharmacy Intelligence Network | Loaded');
