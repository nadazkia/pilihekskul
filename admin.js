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
  let cache = null;

  const byId = (...ids) => {
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) return el;
    }
    return null;
  };

  const esc = (v) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const notify = (msg, isError = false) => {
    const el = byId("admin-toast", "adminToast", "toast", "alertBox");
    if (el) {
      el.textContent = msg;
      el.classList.remove("hidden", "error", "success");
      el.classList.add(isError ? "error" : "success");
    } else if (isError) {
      console.error("[Admin]", msg);
    }
  };

  const setBusy = (busy) => {
    const loader = byId("admin-loader", "adminLoader", "loader");
    if (loader) loader.classList.toggle("hidden", !busy);
    document.querySelectorAll("button[data-admin-action]").forEach((b) => {
      b.disabled = busy;
    });
  };

  const setToken = (val) => {
    token = String(val || "").trim();
    try {
      token
        ? sessionStorage.setItem(TOKEN_KEY, token)
        : sessionStorage.removeItem(TOKEN_KEY);
    } catch (_) {}
  };

  const getToken = () => {
    try {
      return String(sessionStorage.getItem(TOKEN_KEY) || "").trim();
    } catch (_) {
      return "";
    }
  };

  const setLoggedInView = (loggedIn) => {
    const loginEl = byId(
      "login-section",
      "loginSection",
      "adminLoginCard",
      "loginBox",
    );
    const dashEl = byId(
      "dashboard-section",
      "dashboardSection",
      "adminDashboard",
      "dashboardBox",
    );
    if (loginEl) loginEl.classList.toggle("hidden", loggedIn);
    if (dashEl) dashEl.classList.toggle("hidden", !loggedIn);
  };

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

  const SETTING_FIELDS = {
    cfgNamaAplikasi: "NAMA_APLIKASI",
    cfgSemester: "SEMESTER",
    cfgTahunAjaran: "TAHUN_AJARAN",
    cfgTanggalMulai: "TANGGAL_MULAI",
    cfgTanggalSelesai: "TANGGAL_SELESAI",
    cfgZonaWaktu: "ZONA_WAKTU",
    cfgStatusPendaftaran: "STATUS_PENDAFTARAN",
    cfgFiturKoreksi: "FITUR_KOREKSI",
  };

  function renderDashboard(data) {
    const s = data.statistik || {};
    const stats = {
      statTotalSiswa: s.totalSiswaAktif ?? 0,
      statSudahMemilih: s.sudahMemilih ?? 0,
      statBelumMemilih: s.belumMemilih ?? 0,
      statPersen: `${s.persenPartisipasi ?? 0}%`,
      statTotalPagi: s.totalPagi ?? 0,
      statTotalSiang: s.totalSiang ?? 0,
      statStatusPendaftaran: (data.statusInfo && data.statusInfo.label) || "-",
    };
    Object.entries(stats).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    });

    const p = data.pengaturan || {};
    Object.entries(SETTING_FIELDS).forEach(([id, key]) => {
      const el = document.getElementById(id);
      if (el && p[key] !== undefined) el.value = p[key];
    });

    const ekskulBody = byId("rekapEkskulBody", "ekskulTableBody");
    if (ekskulBody) {
      const list = Array.isArray(data.rekapEkskul) ? data.rekapEkskul : [];
      ekskulBody.innerHTML = list.length
        ? list
            .map((item) => {
              const aktif = String(item.status || "").toUpperCase() === "AKTIF";
              const next = aktif ? "NONAKTIF" : "AKTIF";
              return `<tr>
                <td>${esc(item.id)}</td>
                <td>${esc(item.nama)}</td>
                <td>${esc(item.sesi)}</td>
                <td>${esc(item.jam || "-")}</td>
                <td>${esc(item.jumlah ?? 0)} (${esc(item.persen ?? 0)}%)</td>
                <td>${esc(item.status)}</td>
                <td><button type="button" data-admin-action="toggle-ekskul" data-ekskul-id="${esc(item.id)}" data-next-status="${next}">${aktif ? "Nonaktifkan" : "Aktifkan"}</button></td>
              </tr>`;
            })
            .join("")
        : '<tr><td colspan="7">Belum ada data ekstrakurikuler.</td></tr>';
    }

    renderStudents(data.dataSiswa || []);
  }

  function renderStudents(rows) {
    const tbody = byId("dataSiswaBody", "siswaTableBody");
    if (!tbody) return;

    const filterEl = byId("filterSiswaInput", "searchSiswaAdmin");
    const q = String((filterEl && filterEl.value) || "")
      .trim()
      .toLowerCase();

    const filtered = rows.filter(
      (r) =>
        !q ||
        [r.id, r.nama, r.kelas, r.pagi, r.siang].some((v) =>
          String(v || "")
            .toLowerCase()
            .includes(q),
        ),
    );

    tbody.innerHTML = filtered.length
      ? filtered
          .map(
            (r) => `<tr>
              <td>${esc(r.id)}</td>
              <td>${esc(r.nama)}</td>
              <td>${esc(r.kelas)}</td>
              <td>${esc(r.pagi || "-")}</td>
              <td>${esc(r.siang || "-")}</td>
              <td>${r.sudahMemilih ? "Sudah" : "Belum"}</td>
            </tr>`,
          )
          .join("")
      : '<tr><td colspan="6">Tidak ada data siswa yang cocok.</td></tr>';
  }

  async function loadDashboard() {
    if (!token) return setLoggedInView(false);
    setBusy(true);
    try {
      const data = await apiPost({ action: "admin_dashboard", token });
      cache = data;
      setLoggedInView(true);
      renderDashboard(data);
    } catch (err) {
      const msg = err.message || "Gagal memuat dashboard admin.";
      if (/sesi|token|tidak valid|berakhir/i.test(msg)) {
        setToken("");
        setLoggedInView(false);
      }
      notify(msg, true);
    } finally {
      setBusy(false);
    }
  }

  async function adminLogin(pinOverride) {
    const rawOverride =
      pinOverride && typeof pinOverride === "object" ? "" : pinOverride;
    const pinEl =
      byId(
        "admin-pin-input",
        "adminPinInput",
        "pinInput",
        "pin",
        "adminPin",
        "inputPin",
        "pinCode",
      ) ||
      document.querySelector(
        '#adminLoginForm input, #loginForm input, input[type="password"]',
      );
    const pin = String(rawOverride ?? (pinEl && pinEl.value) ?? "").trim();

    if (!pin) {
      notify("Masukkan PIN admin terlebih dahulu.", true);
      if (pinEl) pinEl.focus();
      return false;
    }

    setBusy(true);
    try {
      const res = await apiPost({ action: "admin_login", pin });
      if (!res.token) throw new Error("Token sesi admin tidak diterima.");
      setToken(res.token);
      if (pinEl) pinEl.value = "";
      notify("Login admin berhasil.");
      await loadDashboard();
      return true;
    } catch (err) {
      notify(err.message || "Login admin gagal.", true);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function adminLogout() {
    const prev = token;
    setToken("");
    cache = null;
    setLoggedInView(false);
    if (prev) {
      try {
        await apiPost({ action: "admin_logout", token: prev });
      } catch (_) {}
    }
    notify("Anda telah keluar dari mode admin.");
  }

  async function toggleEkskul(idEkskul, newStatus) {
    if (!token) return;
    setBusy(true);
    try {
      const res = await apiPost({
        action: "admin_toggle_ekskul",
        token,
        idEkskul,
        newStatus,
      });
      notify(res.message || "Status ekstrakurikuler diperbarui.");
      await loadDashboard();
    } catch (err) {
      notify(err.message || "Gagal mengubah status ekskul.", true);
    } finally {
      setBusy(false);
    }
  }

  async function saveSettings(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (!token) return;

    const updates = {};
    Object.entries(SETTING_FIELDS).forEach(([id, key]) => {
      const el = document.getElementById(id);
      if (el) updates[key] = String(el.value || "").trim();
    });

    setBusy(true);
    try {
      const res = await apiPost({ action: "admin_settings", token, updates });
      notify(res.message || "Pengaturan disimpan.");
      await loadDashboard();
    } catch (err) {
      notify(err.message || "Gagal menyimpan pengaturan.", true);
    } finally {
      setBusy(false);
    }
  }

  async function backupSpreadsheet() {
    if (!token) return;
    setBusy(true);
    try {
      const res = await apiPost({ action: "admin_backup", token });
      notify(`Backup berhasil: ${res.name || "Selesai"}`);
    } catch (err) {
      notify(err.message || "Gagal membuat backup.", true);
    } finally {
      setBusy(false);
    }
  }

  function exportStudentsCsv() {
    const rows = (cache && cache.dataSiswa) || [];
    if (!rows.length)
      return notify("Tidak ada data siswa untuk diexport.", true);

    const header = [
      "ID_SISWA",
      "NAMA",
      "KELAS",
      "EKSKUL_PAGI",
      "EKSKUL_SIANG",
      "STATUS_MEMILIH",
    ];
    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          r.id,
          r.nama,
          r.kelas,
          r.pagi || "-",
          r.siang || "-",
          r.sudahMemilih ? "SUDAH" : "BELUM",
        ]
          .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
          .join(","),
      ),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rekap_pilihan_ekskul.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  Object.assign(window, {
    adminLogin,
    adminLogout,
    loadDashboard,
    toggleEkskul,
    saveSettings,
    backupSpreadsheet,
    exportStudentsCsv,
  });

  document.addEventListener("DOMContentLoaded", () => {
    const loginForm = byId("adminLoginForm", "loginForm");
    if (loginForm)
      loginForm.addEventListener(
        "submit",
        (e) => (e.preventDefault(), adminLogin()),
      );

    const btnLogin = byId("btnAdminLogin", "btnLogin");
    if (btnLogin && !btnLogin.closest("form"))
      btnLogin.addEventListener("click", () => adminLogin());

    const btnLogout = byId("btnAdminLogout", "btnLogout");
    if (btnLogout) btnLogout.addEventListener("click", adminLogout);

    const btnRefresh = byId("btnRefreshDashboard", "btnRefresh");
    if (btnRefresh) btnRefresh.addEventListener("click", loadDashboard);

    const btnBackup = byId("btnBackup", "btnAdminBackup");
    if (btnBackup) btnBackup.addEventListener("click", backupSpreadsheet);

    const btnExport = byId("btnExportCsv", "btnExport");
    if (btnExport) btnExport.addEventListener("click", exportStudentsCsv);

    const settingsForm = byId("settingsForm", "adminSettingsForm");
    if (settingsForm) settingsForm.addEventListener("submit", saveSettings);

    const btnSave = document.getElementById("btnSaveSettings");
    if (btnSave && !btnSave.closest("form"))
      btnSave.addEventListener("click", saveSettings);

    const filterEl = byId("filterSiswaInput", "searchSiswaAdmin");
    if (filterEl)
      filterEl.addEventListener(
        "input",
        () => cache && renderStudents(cache.dataSiswa || []),
      );

    document.addEventListener("click", (e) => {
      const btn = e.target.closest('button[data-admin-action="toggle-ekskul"]');
      if (!btn) return;
      toggleEkskul(btn.dataset.ekskulId, btn.dataset.nextStatus);
    });

    token = getToken();
    token ? loadDashboard() : setLoggedInView(false);
  });
})();
