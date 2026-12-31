(() => {
  "use strict";

  const API_URL = String(
    window.API_BASE_URL ||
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

  function setLoginError(msg) {
    const el = $("admin-login-err");
    if (!el) return;
    if (!msg) {
      el.textContent = "";
      el.classList.add("hidden");
    } else {
      el.textContent = msg;
      el.classList.remove("hidden");
    }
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

    document
      .querySelectorAll(".tab-btn")
      .forEach((b) => b.classList.remove("active"));
    if (btn) {
      btn.classList.add("active");
    } else {
      const match = document.querySelector(`.tab-btn[onclick*="${tabId}"]`);
      if (match) match.classList.add("active");
    }
  }

  function renderStats(data) {
    const s = data.statistik || {};
    const grid = $("stats-grid");
    if (!grid) return;

    const cards = [
      ["Total Siswa Aktif", s.totalSiswaAktif ?? 0],
      ["Sudah Memilih", s.sudahMemilih ?? 0],
      ["Belum Memilih", s.belumMemilih ?? 0],
      ["Partisipasi", `${s.persenPartisipasi ?? 0}%`],
      ["Pilihan Sesi Pagi", s.totalPagi ?? 0],
      ["Pilihan Sesi Siang", s.totalSiang ?? 0],
    ];

    grid.innerHTML = cards
      .map(
        ([label, val]) => `
          <div class="card stat-card">
            <div class="text-muted">${esc(label)}</div>
            <div class="stat-value">${esc(val)}</div>
          </div>
        `,
      )
      .join("");
  }

  function renderRekap() {
    const tbody = $("tbody-rekap");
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

    if (!filtered.length) {
      tbody.innerHTML =
        '<tr><td colspan="6">Belum ada data ekstrakurikuler.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((item) => {
        const status = String(item.status || "AKTIF").toUpperCase();
        const isAktif = status === "AKTIF";
        const nextStatus = isAktif ? "NONAKTIF" : "AKTIF";
        const id = esc(item.id || item.nama);
        return `
          <tr>
            <td>${esc(item.nama)}</td>
            <td>${esc(item.sesi || "-")}</td>
            <td>${esc(item.jumlah ?? 0)}</td>
            <td>${esc(item.persen ?? 0)}%</td>
            <td><span class="status-pill ${isAktif ? "pill-green" : "pill-red"}">${esc(status)}</span></td>
            <td>
              <button type="button" class="btn btn-outline btn-sm" onclick="toggleEkskul('${id}', '${nextStatus}')">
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
      return [r.id, r.nama, r.kelas, r.pagi, r.siang].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      );
    });

    if (!filtered.length) {
      tbody.innerHTML =
        '<tr><td colspan="6">Tidak ada data siswa yang cocok.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (r) => `
          <tr>
            <td>${esc(r.nama)}</td>
            <td>${esc(r.kelas)}</td>
            <td>${r.sudahMemilih ? "Sudah" : "Belum"}</td>
            <td>${esc(r.pagi || "-")}</td>
            <td>${esc(r.siang || "-")}</td>
            <td>${esc(r.waktu || r.timestamp || "-")}</td>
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
    if ($("set-mulai") && p.TANGGAL_MULAI !== undefined) {
      $("set-mulai").value = p.TANGGAL_MULAI;
    }
    if ($("set-selesai") && p.TANGGAL_SELESAI !== undefined) {
      $("set-selesai").value = p.TANGGAL_SELESAI;
    }
  }

  function renderBadge(data) {
    const badge = $("admin-reg-badge");
    if (!badge) return;
    const info = data.statusInfo || {};
    const isOpen =
      String(
        info.status || data.pengaturan?.STATUS_PENDAFTARAN || "",
      ).toUpperCase() === "BUKA";
    badge.textContent =
      info.label || (isOpen ? "PENDAFTARAN BUKA" : "PENDAFTARAN TUTUP");
    badge.classList.toggle("pill-green", isOpen);
    badge.classList.toggle("pill-red", !isOpen);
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
    }
  }

  async function adminDoLogout() {
    const prev = token;
    setToken("");
    dashData = null;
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
    const updates = {
      STATUS_PENDAFTARAN: $("set-status") ? $("set-status").value : "BUKA",
      FITUR_KOREKSI: $("set-koreksi") ? $("set-koreksi").value : "NONAKTIF",
      TANGGAL_MULAI: $("set-mulai") ? $("set-mulai").value.trim() : "",
      TANGGAL_SELESAI: $("set-selesai") ? $("set-selesai").value.trim() : "",
    };

    setBusy(true, "Menyimpan pengaturan...");
    try {
      const res = await apiPost({ action: "admin_settings", token, updates });
      alert(res.message || "Pengaturan berhasil disimpan.");
      await loadDashboard();
    } catch (err) {
      alert(err.message || "Gagal menyimpan pengaturan.");
    } finally {
      setBusy(false);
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
  });

  document.addEventListener("DOMContentLoaded", () => {
    const form = $("admin-login-card");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        adminLogin();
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
