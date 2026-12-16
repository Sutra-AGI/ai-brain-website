// Public information and enquiry form. Legacy payment routes stay closed.
(function () {
  'use strict';
  try {
    ['aibrain_wire_coords_v1', 'aibrain_investor_verified', 'aibrain_investor_session']
      .forEach(function (key) { sessionStorage.removeItem(key); });
    localStorage.removeItem('aibrain_invest_slots_v1');
  } catch (e) {}

  // Dedicated Investor Portal Mobile Menu Drawer Toggle
  var portalMenuBtn = document.getElementById('portalMenuBtn');
  var portalMobilePanel = document.getElementById('portalMobilePanel');
  var investNav = document.getElementById('investNav');
  if (portalMenuBtn && portalMobilePanel) {
    portalMenuBtn.addEventListener('click', function () {
      var isOpen = portalMobilePanel.classList.toggle('active');
      if (investNav) investNav.classList.toggle('open', isOpen);
      portalMenuBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      if (isOpen) {
        portalMobilePanel.removeAttribute('inert');
      } else {
        portalMobilePanel.setAttribute('inert', '');
      }
    });
    portalMobilePanel.querySelectorAll('a, button').forEach(function (link) {
      link.addEventListener('click', function () {
        portalMobilePanel.classList.remove('active');
        if (investNav) investNav.classList.remove('open');
        portalMenuBtn.setAttribute('aria-expanded', 'false');
        portalMobilePanel.setAttribute('inert', '');
      });
    });
  }

  function initPortalTheme() {
    var syncUi = function () {
      var isDay = document.documentElement.dataset.theme === 'day';
      var icon = isDay ? '🌙' : '☀️';
      var label = isDay ? 'Switch to Night Mode' : 'Switch to Day Mode';
      document.querySelectorAll('#themeBtn, [data-theme-toggle]').forEach(function (btn) {
        btn.textContent = icon;
        btn.setAttribute('aria-pressed', isDay ? 'true' : 'false');
        btn.setAttribute('aria-label', label);
        btn.title = label;
      });
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', isDay ? '#faf9f6' : '#0b0d0e');
    };
    var toggle = function () {
      var isDay = document.documentElement.dataset.theme === 'day';
      var next = isDay ? 'night' : 'day';
      if (next === 'day') document.documentElement.dataset.theme = 'day';
      else delete document.documentElement.dataset.theme;
      try { localStorage.setItem('ai_theme', next); } catch (e) {}
      syncUi();
    };
    syncUi();
    document.querySelectorAll('#themeBtn, [data-theme-toggle]').forEach(function (btn) {
      btn.addEventListener('click', toggle);
    });
  }

  initPortalTheme();
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && portalMenuBtn && portalMenuBtn.getAttribute('aria-expanded') === 'true') {
      portalMenuBtn.click();
      portalMenuBtn.focus();
    }
  });
  document.querySelectorAll('[data-print-doc]').forEach(function (btn) {
    btn.addEventListener('click', function () { window.print(); });
  });

  var form = document.getElementById('enquiryForm');
  if (!form || !window.crypto || !window.crypto.randomUUID) return;
  var status = document.getElementById('enquiryStatus');
  var submit = form.querySelector('button[type=submit]');
  var start = Date.now();
  var requestId = crypto.randomUUID();
  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (submit.disabled) return;
    var fields = Object.fromEntries(new FormData(form));
    if (fields.name.trim().length < 2 || fields.message.trim().length < 10) {
      status.textContent = 'Please check your name and write a question of at least 10 characters.';
      status.focus();
      return;
    }
    submit.disabled = true;
    status.textContent = 'Sending your question…';
    try {
      var delay = 1600 - (Date.now() - start);
      if (delay > 0) await new Promise(function (resolve) { setTimeout(resolve, delay); });
      var response = await fetch('/api/invest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign(fields, { kind: 'enquiry', elapsed: Date.now() - start, requestId: requestId }))
      });
      var result = await response.json();
      if (response.status === 201 && result.ok && result.status === 'enquiry_received' && result.id) {
        status.textContent = 'Question received. Reference ' + result.id + '. No allocation was made.';
        form.reset();
        requestId = crypto.randomUUID();
      } else {
        status.textContent = response.status === 429 ? 'Please wait before trying again.' :
          'We could not confirm receipt. Please retry or email the founder.' + (result.id ? ' Reference ' + result.id : '');
      }
    } catch (e) {
      status.textContent = 'We could not confirm receipt. Retry or email the founder.';
    } finally {
      submit.disabled = false;
      status.focus();
    }
  });
  form.hidden = false;
})();
