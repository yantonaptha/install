/**
 * ==============================================================================
 * SHARED CLIENT RUNTIME - FRONTEND STATIS GITHUB PAGES
 * PT KARYA NAPTHA BELIDE - Chemical System
 * - TANPA SECRET / TOKEN HARDCODED
 * - Komunikasi ke GAS via fetch text/plain (tanpa preflight CORS)
 * - Kanvas TTD Tahan Resize / Keyboard HP + Opsi TTD Basah
 * ==============================================================================
 */

(function () {
  // Ganti URL ini bila Deployment /exec GAS Anda berubah
  const GAS_API_URL = 'https://script.google.com/macros/s/AKfycbzgGIwU4FbC6ctoifmIPbB95um690_vVuKEIp78TAsC8xp4eMKJLtKSK8tFv56PAJG_Zg/exec';
  const TOKEN_KEY = 'knb_install_session_token_v2';

  window.PAGE_MAP = {
    portal: 'index.html?portal=1',
    permintaan: 'permint.html',
    laporan: 'pasang.html',
    bongkar: 'bongkar.html',
    remoteReview: 'remote-review.html',
    file: 'file.html',
    dataFile: 'file.html',
    print: 'print.html',
    wasign: 'wasign.html'
  };

  window.APP_STATE = {
    user: null,
    permissions: null,
    allowedPages: []
  };

  window.getQueryParam = function (name) {
    const params = new URLSearchParams(window.location.search);
    return params.get(name) || '';
  };

  window.escapeHtml = function (str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  window.getSessionToken = function () {
    try {
      return localStorage.getItem(TOKEN_KEY) || '';
    } catch (e) {
      return '';
    }
  };

  window.saveSessionToken = function (token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, String(token));
    } catch (e) {}
  };

  window.clearSessionToken = function () {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch (e) {}
  };

  /**
   * Tangkap token dari query string (?token=...) lalu bersihkan dari URL bar
   */
  window.captureTokenFromUrl = function (preserveParams = []) {
    const url = new URL(window.location.href);
    const urlToken = url.searchParams.get('token');
    if (urlToken) {
      window.saveSessionToken(urlToken);
      const nextParams = new URLSearchParams();
      preserveParams.forEach((p) => {
        const val = url.searchParams.get(p);
        if (val) nextParams.set(p, val);
      });
      const qs = nextParams.toString();
      const cleanUrl = url.pathname + (qs ? '?' + qs : '');
      window.history.replaceState({}, document.title, cleanUrl);
    }
    return window.getSessionToken();
  };

  /**
   * Pemanggil API Backend GAS menggunakan text/plain agar bebas CORS preflight OPTIONS
   */
  window.apiCall = async function (action, payload = {}, opts = {}) {
    const token = (opts.token !== undefined) ? opts.token : window.getSessionToken();
    const autoRedirect = opts.autoRedirectOnAuthError !== false;

    const body = Object.assign({}, payload || {}, { action: action });
    if (token) body.token = token;

    let response;
    try {
      response = await fetch(GAS_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body),
        redirect: 'follow'
      });
    } catch (netErr) {
      throw new Error('Koneksi ke server gagal. Periksa internet Anda dan coba lagi.');
    }

    let data;
    try {
      data = await response.json();
    } catch (parseErr) {
      throw new Error('Respons server tidak valid.');
    }

    if (!data || data.ok === false) {
      if (data && data.code === 'UNAUTHORIZED') {
        window.clearSessionToken();
        if (autoRedirect) {
          window.location.replace('index.html?expired=1');
          throw new Error(data.message || 'Sesi telah berakhir.');
        }
      }
      throw new Error((data && data.message) ? data.message : 'Operasi gagal.');
    }

    return data;
  };

  window.logoutAndRedirect = async function () {
    const token = window.getSessionToken();
    try {
      if (token) {
        await window.apiCall('auth.logout', {}, { token: token, autoRedirectOnAuthError: false });
      }
    } catch (e) {}
    window.clearSessionToken();
    window.location.replace('index.html');
  };

  window.renderUserStrip = function (containerId, user) {
    const el = document.getElementById(containerId);
    if (!el || !user) return;
    el.innerHTML = `
      <div>
        <div class="user-strip-name">👤 ${window.escapeHtml(user.nama)} (${window.escapeHtml(user.nik)})</div>
        <div class="user-strip-meta">${window.escapeHtml(user.divisi)} • Level ${window.escapeHtml(user.level)}</div>
      </div>
      <div class="user-strip-actions">
        <a href="index.html?portal=1" class="btn-secondary" style="padding:5px 9px; font-size:11px;">🏠 Menu</a>
        <button type="button" onclick="window.logoutAndRedirect()" class="btn-secondary" style="padding:5px 9px; font-size:11px; color:#c53030; border-color:#feb2b2; background:#fff5f5;">🚪</button>
      </div>
    `;
  };

  /**
   * Bootstrap Halaman Terproteksi (Validasi Token + RBAC + Render User Strip)
   */
  window.initProtectedPage = async function (requiredPageKey, opts = {}) {
    const token = window.captureTokenFromUrl(opts.preserveParams || ['reviewId', 'draftId', 'id']);
    if (!token) {
      window.location.replace('index.html?expired=1');
      return null;
    }

    const sess = await window.apiCall('auth.getSession', {}, { autoRedirectOnAuthError: true });
    if (!sess || !sess.user) {
      window.clearSessionToken();
      window.location.replace('index.html?expired=1');
      return null;
    }

    window.APP_STATE.user = sess.user;
    window.APP_STATE.permissions = sess.permissions || {};
    window.APP_STATE.allowedPages = sess.allowedPages || [];

    if (requiredPageKey && window.APP_STATE.allowedPages.indexOf(requiredPageKey) === -1) {
      throw new Error('FORBIDDEN: Level / Divisi akun Anda tidak memiliki akses ke halaman ini.');
    }

    if (opts.userStripId) {
      window.renderUserStrip(opts.userStripId, sess.user);
    }

    return sess;
  };

  /**
   * Kanvas Tanda Tangan Kebal Error:
   * - Tahan resize & virtual keyboard HP (snapshot buffer preserved jika lebar berubah)
   * - Latar putih solid (anti kotak hitam PDF)
   * - Opsi skip / TTD Basah terintegrasi
   */
  window.createResilientSignaturePad = function (cfg) {
    const canvas = document.getElementById(cfg.canvasId);
    const hintEl = cfg.hintId ? document.getElementById(cfg.hintId) : null;
    const wrapperEl = canvas ? canvas.closest('.signature-wrapper') : null;
    const skipCheckbox = cfg.skipCheckboxId ? document.getElementById(cfg.skipCheckboxId) : null;

    let hasDrawn = false;
    let isDrawing = false;
    let lastCssWidth = 0;
    let lastCssHeight = 0;

    function paintWhite(ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    function applyContextStyle(ctx, ratio) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(ratio, ratio);
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#000080';
    }

    function initOrResize(force) {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      // Abaikan resize tinggi saja akibat keyboard HP muncul jika lebar tetap
      if (!force && lastCssWidth > 0 && Math.abs(rect.width - lastCssWidth) < 2) {
        return;
      }

      let snapshotUrl = '';
      if (hasDrawn && canvas.width > 0 && canvas.height > 0) {
        try {
          snapshotUrl = canvas.toDataURL('image/png');
        } catch (e) {
          snapshotUrl = '';
        }
      }

      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      lastCssWidth = rect.width;
      lastCssHeight = rect.height;

      canvas.width = Math.round(rect.width * ratio);
      canvas.height = Math.round(rect.height * ratio);

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      paintWhite(ctx);
      applyContextStyle(ctx, ratio);

      if (snapshotUrl) {
        const img = new Image();
        img.onload = () => {
          try {
            ctx.drawImage(img, 0, 0, rect.width, rect.height);
          } catch (e) {}
        };
        img.src = snapshotUrl;
      }
    }

    if (canvas) {
      initOrResize(true);

      const getPos = (e) => {
        const r = canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };

      canvas.onpointerdown = (e) => {
        if (skipCheckbox && skipCheckbox.checked) return;
        const rect = canvas.getBoundingClientRect();
        if (canvas.width === 0 || Math.abs(rect.width - lastCssWidth) > 2) {
          initOrResize(true);
        }
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        isDrawing = true;
        hasDrawn = true;
        if (hintEl) hintEl.style.display = 'none';
        const p = getPos(e);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (err) {}
        e.preventDefault();
      };

      canvas.onpointermove = (e) => {
        if (!isDrawing) return;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        const p = getPos(e);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        e.preventDefault();
      };

      canvas.onpointerup = () => { isDrawing = false; };
      canvas.onpointercancel = () => { isDrawing = false; };

      window.addEventListener('resize', () => initOrResize(false));
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => initOrResize(false));
        ro.observe(canvas);
      }
    }

    if (skipCheckbox) {
      skipCheckbox.addEventListener('change', () => {
        const skipped = skipCheckbox.checked;
        if (wrapperEl) {
          wrapperEl.classList.toggle('sig-disabled', skipped);
        }
        if (hintEl) {
          hintEl.style.display = (skipped || !hasDrawn) ? 'block' : 'none';
          if (skipped) {
            hintEl.textContent = 'Mode TTD Basah Aktif (Dicetak Kosong)';
          } else {
            hintEl.textContent = cfg.defaultHint || 'Goreskan Tanda Tangan di Sini';
          }
        }
      });
    }

    return {
      clear: function () {
        if (!canvas) return;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) paintWhite(ctx);
        hasDrawn = false;
        if (hintEl && (!skipCheckbox || !skipCheckbox.checked)) {
          hintEl.textContent = cfg.defaultHint || 'Goreskan Tanda Tangan di Sini';
          hintEl.style.display = 'block';
        }
      },
      refreshSize: function () {
        initOrResize(true);
      },
      isSkipped: function () {
        return Boolean(skipCheckbox && skipCheckbox.checked);
      },
      hasSignature: function () {
        return hasDrawn;
      },
      getBase64: function () {
        if (skipCheckbox && skipCheckbox.checked) return '-';
        if (!canvas || !hasDrawn) return '';
        try {
          return canvas.toDataURL('image/png');
        } catch (e) {
          return '';
        }
      }
    };
  };

  /**
   * Helper Kompresi Gambar Client-Side Aman (Canvas Resizer)
   */
  window.compressImageFile = function (file, maxWidth = 1440, quality = 0.76) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.onload = (e) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Format gambar tidak valid.'));
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          if (width >= height && width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else if (height > width && height > maxWidth) {
            width = Math.round((width * maxWidth) / height);
            height = maxWidth;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  };
})();
