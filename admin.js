(() => {
  "use strict";

  const API_URL = String(
    (typeof window !== "undefined" && window.API_BASE_URL) ||
      (typeof API_BASE_URL !== "undefined" ? API_BASE_URL : "") ||
      (window.APP_CONFIG && window.APP_CONFIG.API_BASE_URL) ||
      (window.CONFIG && window.CONFIG.API_BASE_URL) ||
      "https://pilihekskul.nadazkia18.workers.dev",
  )
    .trim()
    .replace(/\/+$/, "");

  const TOKEN_KEY = "pilihekskul_admin_token_v1";
  let token = "";
  let dashData = null;

  const $ = (id) => document.getElementById(id);

  const esc = (v) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  function setBusy(busy, text = "Memproses...") {
    const loader = $("global-loader");
    const label = $("loader-text");
    if (label) label.textContent = text;
    if (loader) loader.classList.toggle("hidden", !busy);
  }

  function setButtonLoading(btn, loading, loadingText, defaultText) {
    if (!btn) return;
    btn.disabled = loading;
    btn.classList.toggle("is-loading", loading);
    const spinner = btn.querySelector(".btn-spinner");
    const textEl = btn.querySelector(".btn-text");
    if (spinner) spinner.classList.toggle("hidden", !loading);
    if (textEl) textEl.textContent = loading ? loadingText : defaultText;
  }

  function setAlert(id, msg, type = "err") {
    const el = $(id);
    if (!el) return;
    if (!msg) {
      el.textContent = "";
      el.classList.add("hidden");
    } else {
      el.className = `alert alert-${type}`;
      el.textContent = msg;
      el.classList.remove("hidden");
    }
  }

  function setLoginError(msg) {
    setAlert("admin-login-err", msg, "err");
  }

  function formatDeadlineWib(raw) {
    const val = String(raw || "").trim();
    if (!val) return "";

    const hariList = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const bulanPendek = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const bulanMap = {
      jan: 0, januari: 0, january: 0,
      feb: 1, februari: 1, february: 1,
      mar: 2, maret: 2, march: 2,
      apr: 3, april: 3,
      mei: 4, may: 4,
      jun: 5, juni: 5, june: 5,
      jul: 6, juli: 6, july: 6,
      agu: 7, agt: 7, agustus: 7, aug: 7, august: 7,
      sep: 8, sept: 8, september: 8,
      okt: 9, oktober: 9, oct: 9, october: 9,
      nov: 10, november: 10,
      des: 11, desember: 11, dec: 11, december: 11,
    };

    const pad2 = (n) => String(n).padStart(2, "0");
    const buildOutput = (y, m, d, hh, mm, hasTime) => {
      if (!Number.isFinite(y) || m < 0 || m > 11 || d < 1 || d > 31) return "";
      const dayName = hariList[new Date(Date.UTC(y, m, d)).getUTCDay()];
      const datePart = `${dayName}, ${d} ${bulanPendek[m]} ${y}`;
      if (hasTime && Number.isFinite(hh) && Number.isFinite(mm)) {
        return `${datePart} ${pad2(hh)}:${pad2(mm)} WIB`;
      }
      return `${datePart} WIB`;
    };

    if (/(Z|[+-]\d{2}:?\d{2})$/i.test(val) && /^\d{4}-\d{2}-\d{2}[T\s]/.test(val)) {
      const parsed = new Date(val);
      if (!Number.isNaN(parsed.getTime())) {
        const wib = new Date(parsed.getTime() + 7 * 60 * 60 * 1000);
        return buildOutput(
          wib.getUTCFullYear(),
          wib.getUTCMonth(),
          wib.getUTCDate(),
          wib.getUTCHours(),
          wib.getUTCMinutes(),
          true,
        );
      }
    }

    const isoMatch = val.match(
      /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(?:pukul\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?)?/i,
    );
    if (isoMatch) {
      return buildOutput(
        Number(isoMatch[1]),
        Number(isoMatch[2]) - 1,
        Number(isoMatch[3]),
        Number(isoMatch[4]),
        Number(isoMatch[5]),
        isoMatch[4] !== undefined && isoMatch[5] !== undefined,
      );
    }

    const dmyMatch = val.match(
      /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T\s]+(?:pukul\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?)?/i,
    );
    if (dmyMatch) {
      return buildOutput(
        Number(dmyMatch[3]),
        Number(dmyMatch[2]) - 1,
        Number(dmyMatch[1]),
        Number(dmyMatch[4]),
        Number(dmyMatch[5]),
        dmyMatch[4] !== undefined && dmyMatch[5] !== undefined,
      );
    }

    const textMatch = val.match(
      /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})(?:[,\s]+(?:pukul\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?)?/i,
    );
    if (textMatch) {
      const mIdx = bulanMap[textMatch[2].toLowerCase()];
      if (mIdx !== undefined) {
        return buildOutput(
          Number(textMatch[3]),
          mIdx,
          Number(textMatch[1]),
          Number(textMatch[4]),
          Number(textMatch[5]),
          textMatch[4] !== undefined && textMatch[5] !== undefined,
        );
      }
    }

    const fallbackDate = new Date(val);
    if (!Number.isNaN(fallbackDate.getTime())) {
      const hasTime = /\d{1,2}[:.]\d{2}/.test(val);
      if (/(GMT|UTC|[+-]\d{2}:?\d{2})/i.test(val)) {
        const wib = new Date(fallbackDate.getTime() + 7 * 60 * 60 * 1000);
        return buildOutput(
          wib.getUTCFullYear(),
          wib.getUTCMonth(),
          wib.getUTCDate(),
          wib.getUTCHours(),
          wib.getUTCMinutes(),
          hasTime,
        );
      }
      return buildOutput(
        fallbackDate.getFullYear(),
        fallbackDate.getMonth(),
        fallbackDate.getDate(),
        fallbackDate.getHours(),
        fallbackDate.getMinutes(),
        hasTime,
      );
    }

    return /\bWIB\b/i.test(val) ? val : `${val} WIB`;
  }

  function setToken(val) {
    token = String(val || "").trim();
    try {
      token
        ? sessionStorage.setItem(TOKEN_KEY, token)
        : sessionStorage.removeItem(TOKEN_KEY);
    } catch (_) {}
  }

  function getToken() {
    try {
      return String(sessionStorage.getItem(TOKEN_KEY) || "").trim();
    } catch (_) {
      return "";
    }
  }

  function setLoggedInView(loggedIn) {
    const loginCard = $("admin-login-card");
    const app = $("admin-app");
    if (loginCard) loginCard.classList.toggle("hidden", loggedIn);
    if (app) app.classList.toggle("hidden", !loggedIn);
  }

  async function apiPost(payload) {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
    });

    const raw = await res.text();
    let data;
    try {
      data = JSON.parse(raw);
    } catch (_) {
      throw new Error(`Respons server bukan JSON valid (HTTP ${res.status}).`);
    }

    if (!res.ok || !data || data.ok === false) {
      throw new Error(
        (data && data.message) || `Permintaan gagal (HTTP ${res.status}).`,
      );
    }
    return data;
  }

  function showTab(tabId, btn) {
    document
      .querySelectorAll(".admin-tab")
      .forEach((el) => el.classList.add("hidden"));
    const target = $(tabId);
    if (target) target.classList.remove("hidden");

    document.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
    });
    const activeBtn =
      btn || document.querySelector(`.tab-btn[onclick*="${tabId}"]`);
    if (activeBtn) {
      activeBtn.classList.add("active");
      activeBtn.setAttribute("aria-selected", "true");
    }
  }

  function renderStats(data) {
    const s = data.statistik || {};
    const grid = $("stats-grid");
    if (!grid) return;

    const cards = [
      ["Total Siswa Aktif", s.totalSiswaAktif ?? 0, "blue"],
      ["Sudah Memilih", s.sudahMemilih ?? 0, "green"],
      ["Belum Memilih", s.belumMemilih ?? 0, "yellow"],
      ["Partisipasi", `${s.persenPartisipasi ?? 0}%`, "cyan"],
      ["Pilihan Sesi Pagi", s.totalPagi ?? 0, "navy"],
      ["Pilihan Sesi Siang", s.totalSiang ?? 0, "navy"],
    ];

    grid.innerHTML = cards
      .map(
        ([label, val, accent]) => `
          <div class="stat-card stat-accent-${accent}">
            <div class="stat-label">${esc(label)}</div>
            <div class="stat-value">${esc(val)}</div>
          </div>
        `,
      )
      .join("");
  }

  function renderRekap() {
    const tbody = $("tbody-rekap");
    const countInfo = $("rekap-count-info");
    if (!tbody) return;

    const sesiFilter = String(
      ($("filter-sesi") && $("filter-sesi").value) || "",
    ).toUpperCase();
    const list = Array.isArray(dashData && dashData.rekapEkskul)
      ? dashData.rekapEkskul
      : [];

    const filtered = list.filter((item) => {
      if (!sesiFilter) return true;
      return String(item.sesi || "").toUpperCase() === sesiFilter;
    });

    if (countInfo) {
      countInfo.textContent = `Menampilkan ${filtered.length} dari ${list.length} ekstrakurikuler`;
    }

    if (!filtered.length) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="table-empty">Belum ada data ekstrakurikuler.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((item) => {
        const status = String(item.status || "AKTIF").toUpperCase();
        const isAktif = status === "AKTIF";
        const nextStatus = isAktif ? "NONAKTIF" : "AKTIF";
        const rawId = item.id || item.nama || "";
        const sesiLabel = String(item.sesi || "-").toUpperCase();
        const sesiPill =
          sesiLabel === "PAGI"
            ? "pill-blue"
            : sesiLabel === "SIANG"
              ? "pill-cyan"
              : "pill-yellow";
        const pct = Math.max(0, Math.min(100, Number(item.persen ?? 0) || 0));

        return `
          <tr>
            <td class="cell-strong">${esc(item.nama)}</td>
            <td><span class="status-pill ${sesiPill} pill-xs">${esc(sesiLabel)}</span></td>
            <td class="col-num">${esc(item.jumlah ?? 0)}</td>
            <td class="col-pct">
              <div class="pct-wrap">
                <div class="pct-bar" aria-hidden="true">
                  <div class="pct-fill" style="width:${pct}%"></div>
                </div>
                <span class="pct-text">${esc(item.persen ?? 0)}%</span>
              </div>
            </td>
            <td><span class="status-pill ${isAktif ? "pill-green" : "pill-red"} pill-xs">${esc(status)}</span></td>
            <td class="col-action no-print">
              <button
                type="button"
                class="btn btn-outline btn-sm btn-toggle-ekskul"
                data-id="${esc(rawId)}"
                data-next="${esc(nextStatus)}"
              >
                ${isAktif ? "Nonaktifkan" : "Aktifkan"}
              </button>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function renderSiswa() {
    const tbody = $("tbody-siswa");
    const countInfo = $("siswa-count-info");
    if (!tbody) return;

    const q = String(
      ($("admin-search-siswa") && $("admin-search-siswa").value) || "",
    )
      .trim()
      .toLowerCase();
    const statusFilter = String(
      ($("admin-filter-status") && $("admin-filter-status").value) || "",
    ).toUpperCase();

    const rows = Array.isArray(dashData && dashData.dataSiswa)
      ? dashData.dataSiswa
      : [];
    const filtered = rows.filter((r) => {
      const sudah = Boolean(r.sudahMemilih);
      if (statusFilter === "SUDAH" && !sudah) return false;
      if (statusFilter === "BELUM" && sudah) return false;
      if (!q) return true;
      return [r.nama, r.kelas, r.pagi, r.siang].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      );
    });

    if (countInfo) {
      countInfo.textContent = `Menampilkan ${filtered.length} dari ${rows.length} siswa`;
    }

    if (!filtered.length) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="table-empty">Tidak ada data siswa yang cocok.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (r) => `
          <tr>
            <td class="cell-strong">${esc(r.nama)}</td>
            <td>${esc(r.kelas || "-")}</td>
            <td>
              <span class="status-pill ${r.sudahMemilih ? "pill-green" : "pill-yellow"} pill-xs">
                ${r.sudahMemilih ? "Sudah Memilih" : "Belum Memilih"}
              </span>
            </td>
            <td>${esc(r.pagi || "-")}</td>
            <td>${esc(r.siang || "-")}</td>
            <td class="cell-nowrap">${esc(r.waktu || r.timestamp || "-")}</td>
          </tr>
        `,
      )
      .join("");
  }

  function renderSettings(data) {
    const p = data.pengaturan || {};
    if ($("set-status") && p.STATUS_PENDAFTARAN !== undefined) {
      $("set-status").value = String(p.STATUS_PENDAFTARAN).toUpperCase();
    }
    if ($("set-koreksi") && p.FITUR_KOREKSI !== undefined) {
      $("set-koreksi").value = String(p.FITUR_KOREKSI).toUpperCase();
    }
    if ($("set-selesai") && p.TANGGAL_SELESAI !== undefined) {
      $("set-selesai").value = p.TANGGAL_SELESAI;
    }
  }

  function renderBadge(data) {
    const badge = $("admin-reg-badge");
    const info = data.statusInfo || {};
    const p = data.pengaturan || {};
    const isOpen =
      String(info.status || p.STATUS_PENDAFTARAN || "").toUpperCase() === "BUKA";

    if (badge) {
      badge.textContent =
        info.label || (isOpen ? "PENDAFTARAN BUKA" : "PENDAFTARAN TUTUP");
      badge.className = `status-pill ${isOpen ? "pill-green" : "pill-red"}`;
    }

    const deadlineChip = $("admin-deadline-chip");
    const deadlineVal = $("admin-deadline-val");
    const formatted = formatDeadlineWib(p.TANGGAL_SELESAI);
    if (deadlineChip && deadlineVal) {
      if (formatted) {
        deadlineVal.textContent = formatted;
        deadlineChip.classList.remove("hidden");
      } else {
        deadlineChip.classList.add("hidden");
      }
    }
  }

  function renderDashboard(data) {
    dashData = data;
    renderBadge(data);
    renderStats(data);
    renderRekap();
    renderSiswa();
    renderSettings(data);
  }

  async function loadDashboard() {
    if (!token) {
      setLoggedInView(false);
      return;
    }
    setBusy(true, "Memuat dashboard admin...");
    try {
      const data = await apiPost({ action: "admin_dashboard", token });
      setLoggedInView(true);
      setLoginError("");
      renderDashboard(data);
    } catch (err) {
      const msg = err.message || "Gagal memuat dashboard admin.";
      if (/sesi|token|tidak valid|berakhir|login/i.test(msg)) {
        setToken("");
        setLoggedInView(false);
        setLoginError(msg);
      } else {
        alert(msg);
      }
    } finally {
      setBusy(false);
    }
  }

  async function adminLogin(pinOverride) {
    const input = $("admin-pin-input");
    const btn = $("btn-admin-login");
    const pin = String(
      pinOverride !== undefined && typeof pinOverride !== "object"
        ? pinOverride
        : (input && input.value) || "",
    ).trim();

    if (!pin) {
      setLoginError("Masukkan PIN admin terlebih dahulu.");
      if (input) input.focus();
      return false;
    }

    setLoginError("");
    setButtonLoading(btn, true, "Memverifikasi...", "Masuk Dashboard");
    setBusy(true, "Memverifikasi PIN admin...");
    try {
      const res = await apiPost({ action: "admin_login", pin });
      if (!res.token) throw new Error("Token sesi admin tidak diterima.");
      setToken(res.token);
      if (input) input.value = "";
      await loadDashboard();
      return true;
    } catch (err) {
      setLoginError(err.message || "Login admin gagal.");
      return false;
    } finally {
      setBusy(false);
      setButtonLoading(btn, false, "Memverifikasi...", "Masuk Dashboard");
    }
  }

  async function adminDoLogout() {
    const prev = token;
    setToken("");
    dashData = null;
    setAlert("setting-alert", "");
    setLoggedInView(false);
    if (prev) {
      try {
        await apiPost({ action: "admin_logout", token: prev });
      } catch (_) {}
    }
  }

  async function toggleEkskul(idEkskul, newStatus) {
    if (!token) return;
    setBusy(true, "Memperbarui status ekskul...");
    try {
      await apiPost({
        action: "admin_toggle_ekskul",
        token,
        idEkskul,
        newStatus,
      });
      await loadDashboard();
    } catch (err) {
      alert(err.message || "Gagal mengubah status ekskul.");
    } finally {
      setBusy(false);
    }
  }

  async function savePengaturan() {
    if (!token) return;
    const btn = $("btn-save-setting");
    const updates = {
      STATUS_PENDAFTARAN: $("set-status") ? $("set-status").value : "BUKA",
      FITUR_KOREKSI: $("set-koreksi") ? $("set-koreksi").value : "NONAKTIF",
      TANGGAL_SELESAI: $("set-selesai") ? $("set-selesai").value.trim() : "",
    };

    setAlert("setting-alert", "");
    setButtonLoading(btn, true, "Menyimpan...", "Simpan Pengaturan");
    setBusy(true, "Menyimpan pengaturan...");
    try {
      const res = await apiPost({ action: "admin_settings", token, updates });
      setAlert(
        "setting-alert",
        res.message || "Pengaturan berhasil disimpan.",
        "ok",
      );
      await loadDashboard();
    } catch (err) {
      setAlert(
        "setting-alert",
        err.message || "Gagal menyimpan pengaturan.",
        "err",
      );
    } finally {
      setBusy(false);
      setButtonLoading(btn, false, "Menyimpan...", "Simpan Pengaturan");
    }
  }

  async function doBackup() {
    if (!token) return;
    setBusy(true, "Membuat backup spreadsheet...");
    try {
      const res = await apiPost({ action: "admin_backup", token });
      alert(`Backup berhasil: ${res.name || "Selesai"}`);
    } catch (err) {
      alert(err.message || "Gagal membuat backup.");
    } finally {
      setBusy(false);
    }
  }

  function printAdminReport() {
    const ts = $("print-timestamp");
    if (ts) {
      ts.textContent = `${new Date().toLocaleString("id-ID")} WIB`;
    }
    window.print();
  }

  function downloadCsv(filename, headers, rows) {
    const lines = [
      headers.join(","),
      ...rows.map((cols) =>
        cols.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCsv(mode) {
    if (!dashData) return alert("Belum ada data untuk diunduh.");

    if (mode === "rekap") {
      const list = dashData.rekapEkskul || [];
      return downloadCsv(
        "rekap_ekskul.csv",
        ["NAMA_EKSKUL", "SESI", "PENDAFTAR", "PERSEN", "STATUS"],
        list.map((x) => [
          x.nama,
          x.sesi,
          x.jumlah ?? 0,
          x.persen ?? 0,
          x.status || "",
        ]),
      );
    }

    const siswa = dashData.dataSiswa || [];
    const rows =
      mode === "belum" ? siswa.filter((r) => !r.sudahMemilih) : siswa;
    const filename =
      mode === "belum" ? "siswa_belum_memilih.csv" : "data_semua_siswa.csv";

    downloadCsv(
      filename,
      ["NAMA", "KELAS", "STATUS", "PAGI", "SIANG", "WAKTU"],
      rows.map((r) => [
        r.nama,
        r.kelas,
        r.sudahMemilih ? "SUDAH" : "BELUM",
        r.pagi || "-",
        r.siang || "-",
        r.waktu || r.timestamp || "-",
      ]),
    );
  }

  Object.assign(window, {
    adminLogin,
    adminDoLogout,
    loadDashboard,
    showTab,
    toggleEkskul,
    savePengaturan,
    doBackup,
    renderRekap,
    renderSiswa,
    exportCsv,
    printAdminReport,
  });

  document.addEventListener("DOMContentLoaded", () => {
    const form = $("admin-login-card");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        adminLogin();
      });
    }

    const tbodyRekap = $("tbody-rekap");
    if (tbodyRekap) {
      tbodyRekap.addEventListener("click", (e) => {
        const btn = e.target.closest(".btn-toggle-ekskul");
        if (!btn) return;
        toggleEkskul(btn.dataset.id, btn.dataset.next);
      });
    }

    token = getToken();
    if (token) {
      loadDashboard();
    } else {
      setLoggedInView(false);
    }
  });
})();
