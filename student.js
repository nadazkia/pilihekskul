(() => {
  "use strict";

  const BASE_API_URL = String(
    (typeof window !== "undefined" && window.API_BASE_URL) ||
      (typeof API_BASE_URL !== "undefined" ? API_BASE_URL : "") ||
      (window.APP_CONFIG && window.APP_CONFIG.API_BASE_URL) ||
      (window.CONFIG && window.CONFIG.API_BASE_URL) ||
      "https://pilihekskul.nadazkia18.workers.dev",
  )
    .trim()
    .replace(/\/+$/, "");

  const state = {
    appInfo: null,
    selectedStudent: null,
    chosenPagi: null,
    chosenSiang: null,
    searchResults: [],
    activeIndex: -1,
    searchTimer: null,
    searchSeq: 0,
    submitting: false,
    currentStep: 1,
  };

  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str ?? "").replace(
      /[&<>"']/g,
      (m) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[m],
    );
  }

  function showLoader(msg = "Memproses...") {
    const label = $("loader-text");
    const overlay = $("global-loader");
    if (label) label.textContent = msg;
    if (overlay) overlay.classList.remove("hidden");
  }

  function hideLoader() {
    const overlay = $("global-loader");
    if (overlay) overlay.classList.add("hidden");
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

  function showAlert(id, message, type = "err") {
    const el = $(id);
    if (!el) return;
    if (!message) {
      el.innerHTML = "";
      el.classList.add("hidden");
      return;
    }
    el.className = `alert alert-${type}`;
    el.innerHTML = message;
    el.classList.remove("hidden");
  }

  function formatDeadlineWib(raw) {
    const val = String(raw || "").trim();
    if (!val) return "";

    const hariList = [
      "Minggu",
      "Senin",
      "Selasa",
      "Rabu",
      "Kamis",
      "Jumat",
      "Sabtu",
    ];
    const bulanPendek = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "Mei",
      "Jun",
      "Jul",
      "Agu",
      "Sep",
      "Okt",
      "Nov",
      "Des",
    ];
    const bulanMap = {
      jan: 0,
      januari: 0,
      january: 0,
      feb: 1,
      februari: 1,
      february: 1,
      mar: 2,
      maret: 2,
      march: 2,
      apr: 3,
      april: 3,
      mei: 4,
      may: 4,
      jun: 5,
      juni: 5,
      june: 5,
      jul: 6,
      juli: 6,
      july: 6,
      agu: 7,
      agt: 7,
      agustus: 7,
      aug: 7,
      august: 7,
      sep: 8,
      sept: 8,
      september: 8,
      okt: 9,
      oktober: 9,
      oct: 9,
      october: 9,
      nov: 10,
      november: 10,
      des: 11,
      desember: 11,
      dec: 11,
      december: 11,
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

    // 1. ISO dengan timezone eksplisit (Z atau +HH:MM / -HH:MM) -> konversi ke WIB (UTC+7)
    if (
      /(Z|[+-]\d{2}:?\d{2})$/i.test(val) &&
      /^\d{4}-\d{2}-\d{2}[T\s]/.test(val)
    ) {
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

    // 2. YYYY-MM-DD [HH:mm[:ss]] tanpa timezone (anggap sudah WIB)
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

    // 3. DD/MM/YYYY atau DD-MM-YYYY [HH:mm[:ss]]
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

    // 4. Teks tanggal Indonesia/Inggris: "[Hari,] D Bulan YYYY [pukul] [HH:mm[:ss]] [WIB]"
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

    // 5. Fallback ke parser JS standar bila ada format lain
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

  async function apiGet(params) {
    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`${BASE_API_URL}?${qs}`);
    const raw = await res.text();
    let data;
    try {
      data = JSON.parse(raw);
    } catch (_) {
      throw new Error(`Respons server tidak valid (HTTP ${res.status}).`);
    }
    if (!res.ok) {
      throw new Error(
        (data && data.message) || `Permintaan gagal (HTTP ${res.status}).`,
      );
    }
    return data;
  }

  async function apiPost(body) {
    const res = await fetch(BASE_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
    });
    const raw = await res.text();
    let data;
    try {
      data = JSON.parse(raw);
    } catch (_) {
      throw new Error(`Respons server tidak valid (HTTP ${res.status}).`);
    }
    if (!res.ok) {
      throw new Error(
        (data && data.message) || `Permintaan gagal (HTTP ${res.status}).`,
      );
    }
    return data;
  }

  function isRegistrationOpen() {
    return Boolean(
      state.appInfo && state.appInfo.status && state.appInfo.status.isOpen,
    );
  }

  function updateStepper(step) {
    state.currentStep = step;
    [1, 2, 3].forEach((n) => {
      const el = $(`stepper-item-${n}`);
      if (!el) return;
      el.classList.toggle("active", n === step);
      el.classList.toggle("completed", n < step);
      if (n === step) {
        el.setAttribute("aria-current", "step");
      } else {
        el.removeAttribute("aria-current");
      }
    });
  }

  function goStep(step) {
    const map = {
      1: "step-nama",
      2: "step-pilihan",
      3: "step-bukti",
      4: "step-selesai",
    };
    Object.values(map).forEach((id) => {
      const el = $(id);
      if (el) el.classList.add("hidden");
    });
    const target = $(map[step]);
    if (target) target.classList.remove("hidden");
    updateStepper(step);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function finishSelection() {
    const heading = $("thanks-heading");
    const studentEl = $("thanks-student-name");
    const deadlineNote = $("thanks-deadline-note");
    const deadlineText = $("thanks-deadline-text");

    const studentName = state.selectedStudent && state.selectedStudent.nama;
    const studentClass = state.selectedStudent && state.selectedStudent.kelas;
    if (heading) {
      heading.textContent = "Syukron, jazakumullah khair!";
    }
    if (studentEl) {
      if (studentName) {
        studentEl.textContent = studentClass
          ? `${studentName} • Kelas ${studentClass}`
          : studentName;
        studentEl.classList.remove("hidden");
      } else if (!studentEl.textContent.trim()) {
        studentEl.classList.add("hidden");
      }
    }

    if (deadlineNote && deadlineText) {
      const info = state.appInfo || {};
      const formattedDeadline = formatDeadlineWib(info.tanggalSelesai);
      if (info.bolehGanti) {
        deadlineNote.classList.remove("is-locked");
        deadlineText.innerHTML = formattedDeadline
          ? `Kamu masih bisa mengganti pilihan ekskul maksimal sampai <strong>${escapeHtml(formattedDeadline)}</strong>.`
          : "Kamu masih bisa mengganti pilihan ekskul selama periode pendaftaran masih dibuka.";
      } else {
        deadlineNote.classList.add("is-locked");
        deadlineText.textContent =
          "Pilihan ekstrakurikuler kamu sudah terkunci dan tidak dapat diubah kembali.";
      }
    }

    state.selectedStudent = null;
    state.chosenPagi = null;
    state.chosenSiang = null;
    goStep(4);
  }

  function renderHeaderInfo(info) {
    const titleEl = $("app-title");
    if (titleEl && info.namaAplikasi) {
      const semester = info.semester ? ` ${info.semester}` : "";
      titleEl.textContent = `${info.namaAplikasi}${semester}`.trim();
    }

    const badge = $("reg-status-badge");
    if (badge) {
      const open = Boolean(info.status && info.status.isOpen);
      const label =
        (info.status && info.status.label) || (open ? "BUKA" : "TUTUP");
      badge.textContent = `STATUS: ${label}`;
      badge.className = `status-pill ${open ? "pill-green" : "pill-red"}`;
    }

    // Hanya tampilkan Deadline Pendaftaran (WIB) jika tersedia (tanpa tanggal mulai / rentang tanggal)
    const deadlineChip = $("deadline-info");
    const deadlineVal = $("deadline-value");
    const formattedDeadline = formatDeadlineWib(info.tanggalSelesai);
    if (deadlineChip && deadlineVal) {
      if (formattedDeadline) {
        deadlineVal.textContent = formattedDeadline;
        deadlineChip.classList.remove("hidden");
      } else {
        deadlineChip.classList.add("hidden");
      }
    }

    const ruleEl = $("rule-correction");
    if (ruleEl) {
      ruleEl.textContent = info.bolehGanti
        ? "Siswa diizinkan mengganti pilihan selama periode pendaftaran dibuka."
        : "Pilihan hanya dapat dikirim 1 kali dan terkunci setelah terkirim.";
    }

    const closedAlert = $("closed-alert");
    const searchInput = $("student-search-input");
    if (!info.status || !info.status.isOpen) {
      const reason =
        (info.status && info.status.reason) ||
        "Pendaftaran ekstrakurikuler saat ini sedang ditutup.";
      if (closedAlert) {
        closedAlert.textContent = reason;
        closedAlert.classList.remove("hidden");
      }
      if (searchInput) searchInput.disabled = true;
    } else {
      if (closedAlert) closedAlert.classList.add("hidden");
      if (searchInput) searchInput.disabled = false;
    }

    const pagiList = Array.isArray(info.ekskulPagi) ? info.ekskulPagi : [];
    const siangList = Array.isArray(info.ekskulSiang) ? info.ekskulSiang : [];
    const jamPagi = pagiList[0] && pagiList[0].jam;
    const jamSiang = siangList[0] && siangList[0].jam;
    const labelPagi = $("label-jam-pagi");
    const labelSiang = $("label-jam-siang");
    if (labelPagi) {
      labelPagi.textContent = jamPagi
        ? `${jamPagi} • Maks. 1`
        : "Pilih maksimal 1";
    }
    if (labelSiang) {
      labelSiang.textContent = jamSiang
        ? `${jamSiang} • Maks. 1`
        : "Pilih maksimal 1";
    }
  }

  function getEkskulQuotaInfo(item) {
    const rawStatus = String(item.status || "AKTIF").toUpperCase();
    const isInactive =
      rawStatus === "NONAKTIF" || rawStatus === "TUTUP" || item.aktif === false;

    let sisa = null;
    if (
      item.sisaKuota !== undefined &&
      item.sisaKuota !== null &&
      item.sisaKuota !== ""
    ) {
      const n = Number(item.sisaKuota);
      if (Number.isFinite(n)) sisa = n;
    } else if (
      item.kuota !== undefined &&
      item.kuota !== null &&
      item.kuota !== ""
    ) {
      const kuota = Number(item.kuota);
      const terisi = Number(item.terisi ?? item.jumlah ?? item.pendaftar ?? 0);
      if (Number.isFinite(kuota) && kuota > 0 && Number.isFinite(terisi)) {
        sisa = Math.max(0, kuota - terisi);
      }
    }

    const isFull = sisa !== null && sisa <= 0;
    return { isInactive, isFull, sisa, rawStatus };
  }

  function isCurrentStudentChoice(sesi, id) {
    if (!state.selectedStudent || !state.selectedStudent.infoPilihan)
      return false;
    const info = state.selectedStudent.infoPilihan;
    return sesi === "PAGI" ? info.idPagi === id : info.idSiang === id;
  }

  function parseTimeRange(jamStr) {
    if (!jamStr) return null;
    const matches = String(jamStr).match(/(\d{1,2})[.:](\d{2})/g);
    if (!matches || matches.length < 2) return null;
    const toMinutes = (tok) => {
      const parts = tok.split(/[.:]/);
      return Number(parts[0]) * 60 + Number(parts[1]);
    };
    const start = toMinutes(matches[0]);
    const end = toMinutes(matches[1]);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
      return null;
    return { start, end };
  }

  function checkScheduleConflict() {
    if (!state.chosenPagi || !state.chosenSiang) return "";
    const a = parseTimeRange(state.chosenPagi.jam);
    const b = parseTimeRange(state.chosenSiang.jam);
    if (a && b && a.start < b.end && b.start < a.end) {
      return `Bentrok jadwal terdeteksi: ${escapeHtml(state.chosenPagi.nama)} (${escapeHtml(state.chosenPagi.jam)}) bertabrakan dengan ${escapeHtml(state.chosenSiang.nama)} (${escapeHtml(state.chosenSiang.jam)}). Silakan sesuaikan pilihan Kamu.`;
    }
    return "";
  }

  function renderSessionGrid(containerId, list, sesi, chosenObj) {
    const grid = $(containerId);
    if (!grid) return;

    if (!Array.isArray(list) || !list.length) {
      grid.innerHTML = `<div class="empty-inline">Belum ada ekstrakurikuler tersedia untuk Sesi ${sesi === "PAGI" ? "Pagi" : "Siang"}.</div>`;
      return;
    }

    grid.innerHTML = list
      .map((item) => {
        const selected = Boolean(chosenObj && chosenObj.id === item.id);
        const alreadyMine = isCurrentStudentChoice(sesi, item.id);
        const { isInactive, isFull, sisa } = getEkskulQuotaInfo(item);
        const disabled = (isInactive || (isFull && !alreadyMine)) && !selected;

        let statusBadge = `<span class="status-pill pill-green pill-xs">Aktif</span>`;
        if (isInactive) {
          statusBadge = `<span class="status-pill pill-red pill-xs">Nonaktif</span>`;
        } else if (isFull && !alreadyMine) {
          statusBadge = `<span class="status-pill pill-red pill-xs">Kuota Penuh</span>`;
        } else if (sisa !== null) {
          statusBadge = `<span class="status-pill ${sisa <= 5 ? "pill-yellow" : "pill-green"} pill-xs">Sisa ${escapeHtml(sisa)}</span>`;
        }

        const sesiText = sesi === "PAGI" ? "Sesi Pagi" : "Sesi Siang";
        const jamText = item.jam ? ` • ${escapeHtml(item.jam)}` : "";

        return `
          <button
            type="button"
            class="ekskul-card${selected ? " selected" : ""}${disabled ? " is-disabled" : ""}"
            data-sesi="${sesi}"
            data-id="${escapeHtml(item.id)}"
            aria-pressed="${selected ? "true" : "false"}"
            ${disabled ? "disabled" : ""}
          >
            <div class="ekskul-card-top">
              <span class="ekskul-session-tag">${sesiText}</span>
              ${statusBadge}
            </div>
            <div class="ekskul-title">${escapeHtml(item.nama)}</div>
            <div class="ekskul-meta">${sesiText}${jamText}</div>
            <div class="ekskul-check" aria-hidden="true">${selected ? "&#10003;" : ""}</div>
          </button>
        `;
      })
      .join("");
  }

  function renderEkskulCards() {
    if (!state.appInfo) return;
    renderSessionGrid(
      "grid-pagi",
      state.appInfo.ekskulPagi,
      "PAGI",
      state.chosenPagi,
    );
    renderSessionGrid(
      "grid-siang",
      state.appInfo.ekskulSiang,
      "SIANG",
      state.chosenSiang,
    );
    updateSelectionSummary();
  }

  function isEmptyChoice(value) {
    const text = String(value ?? "")
      .trim()
      .toLowerCase();
    return (
      !text ||
      text === "-" ||
      text === "tidak memilih" ||
      text === "kosong" ||
      text === "tidak ada"
    );
  }

  function updateSummaryCard(sesiKey, chosenObj) {
    const itemEl = $(`summary-item-${sesiKey}`);
    const badgeEl = $(`summary-badge-${sesiKey}`);
    const valueEl = $(`summary-${sesiKey}`);
    const hasChoice = Boolean(chosenObj);

    if (itemEl) {
      itemEl.classList.toggle("is-selected", hasChoice);
      itemEl.classList.toggle("is-empty", !hasChoice);
    }
    if (badgeEl) {
      badgeEl.textContent = hasChoice ? "Dipilih" : "Tidak memilih";
      badgeEl.className = `status-pill ${hasChoice ? "pill-green" : "pill-yellow"} pill-xs`;
    }
    if (valueEl) {
      valueEl.textContent = hasChoice
        ? `${chosenObj.nama}${chosenObj.jam ? ` (${chosenObj.jam})` : ""}`
        : "Tidak memilih";
    }
  }

  function updateSelectionSummary() {
    const count = (state.chosenPagi ? 1 : 0) + (state.chosenSiang ? 1 : 0);
    const counterText = $("counter-text");
    const counterChips = $("counter-chips");
    if (counterText) {
      counterText.innerHTML = `Pilihan saat ini: <strong>${count}</strong> dari maks. 2 (Wajib min. 1)`;
    }
    if (counterChips) {
      const chips = [];
      if (state.chosenPagi) {
        chips.push(
          `<span class="choice-chip">Pagi: ${escapeHtml(state.chosenPagi.nama)}</span>`,
        );
      }
      if (state.chosenSiang) {
        chips.push(
          `<span class="choice-chip">Siang: ${escapeHtml(state.chosenSiang.nama)}</span>`,
        );
      }
      counterChips.innerHTML = chips.join("");
    }

    updateSummaryCard("pagi", state.chosenPagi);
    updateSummaryCard("siang", state.chosenSiang);

    const conflictMsg = checkScheduleConflict();
    showAlert("conflict-alert", conflictMsg, "err");

    const agreeCb = $("agree-commitment");
    const commitBox = $("commitment-box");
    const committed = Boolean(agreeCb && agreeCb.checked);
    if (commitBox) {
      commitBox.classList.toggle("is-checked", committed);
      if (committed) commitBox.classList.remove("is-invalid");
    }

    const saveBtn = $("btn-simpan-pilihan");
    if (saveBtn && !state.submitting) {
      saveBtn.disabled =
        count === 0 || Boolean(conflictMsg) || !isRegistrationOpen();
    }
  }

  function handleToggleEkskul(sesi, id) {
    if (!state.appInfo) return;
    showAlert("pilihan-alert", "");

    const list =
      sesi === "PAGI"
        ? state.appInfo.ekskulPagi || []
        : state.appInfo.ekskulSiang || [];
    const obj = list.find((e) => String(e.id) === String(id));
    if (!obj) return;

    const current = sesi === "PAGI" ? state.chosenPagi : state.chosenSiang;
    const isUnselecting = Boolean(
      current && String(current.id) === String(obj.id),
    );

    if (!isUnselecting) {
      const { isInactive, isFull } = getEkskulQuotaInfo(obj);
      const alreadyMine = isCurrentStudentChoice(sesi, obj.id);
      if (isInactive) {
        showAlert(
          "pilihan-alert",
          `Ekskul <strong>${escapeHtml(obj.nama)}</strong> sedang nonaktif.`,
          "err",
        );
        return;
      }
      if (isFull && !alreadyMine) {
        showAlert(
          "pilihan-alert",
          `Kuota ekskul <strong>${escapeHtml(obj.nama)}</strong> sudah penuh.`,
          "err",
        );
        return;
      }
    }

    if (sesi === "PAGI") {
      state.chosenPagi = isUnselecting ? null : obj;
    } else {
      state.chosenSiang = isUnselecting ? null : obj;
    }

    renderEkskulCards();
  }

  /* ======================================================================
     Searchable Select (Combobox) — Pilih Nama Siswa
     ====================================================================== */

  function openDropdown() {
    const dd = $("student-dropdown");
    const input = $("student-search-input");
    if (dd) dd.classList.remove("hidden");
    if (input) input.setAttribute("aria-expanded", "true");
  }

  function closeDropdown() {
    const dd = $("student-dropdown");
    const input = $("student-search-input");
    if (dd) dd.classList.add("hidden");
    if (input) input.setAttribute("aria-expanded", "false");
    state.activeIndex = -1;
  }

  function renderDropdownMessage(text, isLoading = false) {
    const dd = $("student-dropdown");
    if (!dd) return;
    dd.innerHTML = `<div class="combobox-empty${isLoading ? " is-loading" : ""}">${escapeHtml(text)}</div>`;
    openDropdown();
  }

  function renderDropdownResults(results) {
    const dd = $("student-dropdown");
    if (!dd) return;
    state.searchResults = results;
    state.activeIndex = -1;

    if (!results.length) {
      renderDropdownMessage(
        "Nama siswa tidak ditemukan. Coba ketik nama depan atau kelas.",
      );
      return;
    }

    dd.innerHTML = results
      .map((s, idx) => {
        let pill = '<span class="status-pill pill-green pill-xs">Pilih</span>';
        if (s.sudahMemilih) {
          pill = s.bolehGanti
            ? '<span class="status-pill pill-yellow pill-xs">Ganti Pilihan</span>'
            : '<span class="status-pill pill-red pill-xs">Sudah Memilih</span>';
        }
        const kelasText = s.kelas ? `Kelas ${escapeHtml(s.kelas)}` : "";
        return `
          <button
            type="button"
            role="option"
            class="combobox-option"
            data-index="${idx}"
            aria-selected="false"
          >
            <div class="combobox-option-main">
              <span class="combobox-option-name">${escapeHtml(s.nama)}</span>
              ${kelasText ? `<span class="combobox-option-meta">${kelasText}</span>` : ""}
            </div>
            ${pill}
          </button>
        `;
      })
      .join("");
    openDropdown();
  }

  function highlightActiveOption(newIndex) {
    const dd = $("student-dropdown");
    if (!dd) return;
    const options = dd.querySelectorAll(".combobox-option");
    if (!options.length) return;
    state.activeIndex = (newIndex + options.length) % options.length;
    options.forEach((el, idx) => {
      const isActive = idx === state.activeIndex;
      el.classList.toggle("is-active", isActive);
      el.setAttribute("aria-selected", isActive ? "true" : "false");
      if (isActive) el.scrollIntoView({ block: "nearest" });
    });
  }

  function filterLocalStudentsIfAny(q) {
    const info = state.appInfo;
    if (!info) return null;
    const localList = Array.isArray(info.daftarSiswa)
      ? info.daftarSiswa
      : Array.isArray(info.siswa)
        ? info.siswa
        : null;
    if (!localList) return null;
    const term = q.toLowerCase();
    return localList.filter((s) =>
      `${s.nama || ""} ${s.kelas || ""}`.toLowerCase().includes(term),
    );
  }

  async function performStudentSearch(rawQuery) {
    const q = String(rawQuery || "").trim();
    const clearBtn = $("btn-clear-search");
    if (clearBtn) clearBtn.classList.toggle("hidden", !q);

    showAlert("nama-alert", "");

    const localResults = filterLocalStudentsIfAny(q);
    if (localResults !== null) {
      renderDropdownResults(localResults.slice(0, 40));
      return;
    }

    if (q.length < 2) {
      state.searchResults = [];
      renderDropdownMessage(
        "Ketik minimal 2 huruf nama atau kelas Kamu untuk mencari.",
      );
      return;
    }

    const seq = ++state.searchSeq;
    renderDropdownMessage("Mencari daftar siswa...", true);
    try {
      const res = await apiGet({ action: "search", q });
      if (seq !== state.searchSeq) return;
      const results = Array.isArray(res && res.results) ? res.results : [];
      renderDropdownResults(results);
    } catch (err) {
      if (seq !== state.searchSeq) return;
      renderDropdownMessage(
        err.message || "Gagal memuat daftar siswa. Coba lagi.",
      );
    }
  }

  function debouncedSearch() {
    const input = $("student-search-input");
    const q = input ? input.value : "";
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => performStudentSearch(q), 250);
  }

  function updateSelectedPreview(student) {
    const card = $("selected-student-preview");
    if (!card) return;
    if (!student) {
      card.classList.add("hidden");
      return;
    }
    const nameEl = $("preview-student-name");
    const classEl = $("preview-student-class");
    if (nameEl) nameEl.textContent = student.nama || "-";
    if (classEl) {
      classEl.textContent = student.kelas
        ? `Kelas ${student.kelas}`
        : "Siswa Terdaftar";
    }
    card.classList.remove("hidden");
  }

  function pickStudent(s) {
    if (!s) return;
    closeDropdown();

    const searchInput = $("student-search-input");
    if (searchInput) searchInput.value = s.nama || "";
    const clearBtn = $("btn-clear-search");
    if (clearBtn) clearBtn.classList.toggle("hidden", !(s.nama || ""));

    if (s.sudahMemilih && !s.bolehGanti) {
      const prev = s.infoPilihan || {};
      updateSelectedPreview(null);
      showAlert(
        "nama-alert",
        `<strong>${escapeHtml(s.nama)}</strong>${s.kelas ? ` (Kelas ${escapeHtml(s.kelas)})` : ""} sudah mengirim pilihan dan perubahan pilihan sedang dikunci.<br>` +
          `Sesi Pagi: <strong>${escapeHtml(prev.pagi || "-")}</strong> &bull; Sesi Siang: <strong>${escapeHtml(prev.siang || "-")}</strong>.`,
        "warn",
      );
      return;
    }

    if (!isRegistrationOpen()) {
      showAlert(
        "nama-alert",
        (state.appInfo &&
          state.appInfo.status &&
          state.appInfo.status.reason) ||
          "Pendaftaran saat ini sedang ditutup.",
        "err",
      );
      return;
    }

    showAlert("nama-alert", "");
    showAlert("pilihan-alert", "");
    state.selectedStudent = s;
    state.chosenPagi = null;
    state.chosenSiang = null;
    const agreeCb = $("agree-commitment");
    if (agreeCb) agreeCb.checked = false;
    updateSelectedPreview(s);

    const namaEl = $("siswa-nama");
    const metaEl = $("siswa-meta");
    if (namaEl) namaEl.textContent = s.nama || "Siswa";
    if (metaEl)
      metaEl.textContent = s.kelas ? `Kelas ${s.kelas}` : "Siswa Terdaftar";

    const existingBanner = $("existing-choice-banner");
    if (s.sudahMemilih && s.infoPilihan && state.appInfo) {
      const pagiList = state.appInfo.ekskulPagi || [];
      const siangList = state.appInfo.ekskulSiang || [];
      if (s.infoPilihan.idPagi) {
        state.chosenPagi =
          pagiList.find((e) => String(e.id) === String(s.infoPilihan.idPagi)) ||
          null;
      }
      if (s.infoPilihan.idSiang) {
        state.chosenSiang =
          siangList.find(
            (e) => String(e.id) === String(s.infoPilihan.idSiang),
          ) || null;
      }
      if (existingBanner) {
        existingBanner.innerHTML =
          `<strong>Mode Ganti Pilihan:</strong> Pilihan sebelumnya &mdash; ` +
          `Pagi: <strong>${escapeHtml(s.infoPilihan.pagi || "-")}</strong>, ` +
          `Siang: <strong>${escapeHtml(s.infoPilihan.siang || "-")}</strong>. ` +
          `Menyimpan pilihan baru akan menggantikan data sebelumnya.`;
        existingBanner.classList.remove("hidden");
      }
    } else if (existingBanner) {
      existingBanner.classList.add("hidden");
    }

    renderEkskulCards();
    goStep(2);
  }

  async function simpanPilihan() {
    if (state.submitting) return;
    showAlert("pilihan-alert", "");

    if (!state.selectedStudent) {
      goStep(1);
      showAlert(
        "nama-alert",
        "Silakan pilih nama siswa terlebih dahulu.",
        "err",
      );
      return;
    }

    if (!state.chosenPagi && !state.chosenSiang) {
      showAlert(
        "pilihan-alert",
        "Silakan pilih minimal 1 ekstrakurikuler (Sesi Pagi atau Sesi Siang).",
        "err",
      );
      return;
    }

    const conflictMsg = checkScheduleConflict();
    if (conflictMsg) {
      showAlert("pilihan-alert", conflictMsg, "err");
      return;
    }

    const agreeCb = $("agree-commitment");
    if (!agreeCb || !agreeCb.checked) {
      const msg =
        "Silakan baca dan centang pernyataan komitmen terlebih dahulu sebelum menyimpan pilihan.";
      const commitBox = $("commitment-box");
      if (commitBox) {
        commitBox.classList.remove("is-invalid");
        // Trigger ulang animasi getar jika tombol ditekan berulang
        void commitBox.offsetWidth;
        commitBox.classList.add("is-invalid");
        commitBox.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      showAlert("pilihan-alert", msg, "err");
      alert(msg);
      if (agreeCb) agreeCb.focus();
      return;
    }

    const btn = $("btn-simpan-pilihan");
    state.submitting = true;
    setButtonLoading(btn, true, "Menyimpan pilihan...", "Simpan Pilihan");
    showLoader("Menyimpan pilihan ekstrakurikuler...");

    try {
      const res = await apiPost({
        action: "submit",
        payload: {
          idSiswa: state.selectedStudent.idSiswa,
          idPagi: state.chosenPagi ? state.chosenPagi.id : "",
          idSiang: state.chosenSiang ? state.chosenSiang.id : "",
        },
      });

      if (!res || res.ok === false) {
        throw new Error(
          (res && res.message) || "Gagal menyimpan pilihan. Silakan coba lagi.",
        );
      }

      const t = res.transaksi || {};
      const badgeEl = $("bukti-badge");
      if (badgeEl) {
        badgeEl.textContent = res.isReplacement
          ? "PILIHAN DIPERBARUI"
          : "BERHASIL DISIMPAN";
        badgeEl.className = "status-pill pill-green";
      }

      const headingEl = $("done-heading");
      if (headingEl) {
        headingEl.textContent = res.isReplacement
          ? "Pilihan ekstrakurikuler Kamu berhasil diperbarui!"
          : "Terima kasih, pilihan Kamu telah tercatat!";
      }

      const pagiVal =
        t.pagi || (state.chosenPagi ? state.chosenPagi.nama : "Tidak memilih");
      const siangVal =
        t.siang ||
        (state.chosenSiang ? state.chosenSiang.nama : "Tidak memilih");

      const rows = [
        t.idTransaksi ? { label: "No. Bukti", value: t.idTransaksi } : null,
        {
          label: "Nama Siswa",
          value: t.nama || state.selectedStudent.nama || "-",
        },
        {
          label: "Kelas",
          value: t.kelas || state.selectedStudent.kelas || "-",
        },
        {
          label: "Sesi Pagi",
          value: isEmptyChoice(pagiVal) ? "Tidak memilih" : pagiVal,
          choiceState: isEmptyChoice(pagiVal) ? "empty" : "selected",
        },
        {
          label: "Sesi Siang",
          value: isEmptyChoice(siangVal) ? "Tidak memilih" : siangVal,
          choiceState: isEmptyChoice(siangVal) ? "empty" : "selected",
        },
        {
          label: "Waktu Kirim",
          value: t.waktu || new Date().toLocaleString("id-ID") + " WIB",
        },
      ].filter(Boolean);

      const summaryEl = $("bukti-ringkasan");
      if (summaryEl) {
        summaryEl.innerHTML = rows
          .map((row) => {
            const stateClass = row.choiceState ? ` is-${row.choiceState}` : "";
            const pillHtml =
              row.choiceState === "selected"
                ? '<span class="status-pill pill-green pill-xs">Dipilih</span>'
                : row.choiceState === "empty"
                  ? '<span class="status-pill pill-yellow pill-xs">Tidak memilih</span>'
                  : "";
            return `
              <div class="receipt-row${stateClass}">
                <span class="receipt-label">${escapeHtml(row.label)}</span>
                <div class="receipt-value-wrap">
                  <strong class="receipt-value">${escapeHtml(row.value)}</strong>
                  ${pillHtml}
                </div>
              </div>
            `;
          })
          .join("");
      }

      goStep(3);
    } catch (err) {
      showAlert(
        "pilihan-alert",
        escapeHtml(err.message || "Koneksi terputus. Silakan coba lagi."),
        "err",
      );
    } finally {
      state.submitting = false;
      hideLoader();
      setButtonLoading(btn, false, "Menyimpan pilihan...", "Simpan Pilihan");
      updateSelectionSummary();
    }
  }

  function resetFormSiswa() {
    state.selectedStudent = null;
    state.chosenPagi = null;
    state.chosenSiang = null;
    state.searchResults = [];
    state.activeIndex = -1;

    const searchInput = $("student-search-input");
    if (searchInput) searchInput.value = "";
    const clearBtn = $("btn-clear-search");
    if (clearBtn) clearBtn.classList.add("hidden");
    const agreeCb = $("agree-commitment");
    if (agreeCb) agreeCb.checked = false;

    showAlert("nama-alert", "");
    showAlert("pilihan-alert", "");
    showAlert("conflict-alert", "");
    updateSelectedPreview(null);
    closeDropdown();
    goStep(1);

    if (searchInput && !searchInput.disabled) {
      setTimeout(() => searchInput.focus(), 100);
    }
  }

  async function loadAppInfo() {
    showLoader("Memuat informasi pendaftaran...");
    try {
      const json = await apiGet({ action: "info" });
      if (!json || !json.ok || !json.data) {
        throw new Error(
          (json && json.message) || "Data aplikasi tidak tersedia.",
        );
      }
      state.appInfo = json.data;
      renderHeaderInfo(state.appInfo);
      renderEkskulCards();
    } catch (err) {
      const badge = $("reg-status-badge");
      if (badge) {
        badge.textContent = "GAGAL MEMUAT";
        badge.className = "status-pill pill-red";
      }
      showAlert(
        "closed-alert",
        escapeHtml(
          err.message ||
            "Gagal memuat data dari server API. Silakan muat ulang halaman.",
        ),
        "err",
      );
    } finally {
      hideLoader();
    }
  }

  function bindEvents() {
    const searchInput = $("student-search-input");
    const clearBtn = $("btn-clear-search");
    const dropdown = $("student-dropdown");
    const combobox = $("student-combobox");

    if (searchInput) {
      searchInput.addEventListener("input", debouncedSearch);
      searchInput.addEventListener("focus", () => {
        if (searchInput.disabled) return;
        const val = searchInput.value.trim();
        if (state.searchResults.length > 0 && val.length >= 2) {
          openDropdown();
        } else {
          performStudentSearch(val);
        }
      });
      searchInput.addEventListener("keydown", (e) => {
        if (dropdown && dropdown.classList.contains("hidden")) {
          if (e.key === "ArrowDown") {
            performStudentSearch(searchInput.value);
          }
          return;
        }
        if (e.key === "ArrowDown") {
          e.preventDefault();
          highlightActiveOption(state.activeIndex + 1);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          highlightActiveOption(state.activeIndex - 1);
        } else if (e.key === "Enter") {
          if (
            state.activeIndex >= 0 &&
            state.searchResults[state.activeIndex]
          ) {
            e.preventDefault();
            pickStudent(state.searchResults[state.activeIndex]);
          }
        } else if (e.key === "Escape") {
          closeDropdown();
        }
      });
    }

    if (clearBtn && searchInput) {
      clearBtn.addEventListener("click", () => {
        searchInput.value = "";
        clearBtn.classList.add("hidden");
        state.selectedStudent = null;
        state.searchResults = [];
        updateSelectedPreview(null);
        showAlert("nama-alert", "");
        searchInput.focus();
        performStudentSearch("");
      });
    }

    if (dropdown) {
      dropdown.addEventListener("click", (e) => {
        const option = e.target.closest(".combobox-option");
        if (!option) return;
        const idx = Number(option.dataset.index);
        if (Number.isInteger(idx) && state.searchResults[idx]) {
          pickStudent(state.searchResults[idx]);
        }
      });
    }

    document.addEventListener("click", (e) => {
      if (combobox && !combobox.contains(e.target)) {
        closeDropdown();
      }
    });

    ["grid-pagi", "grid-siang"].forEach((gridId) => {
      const grid = $(gridId);
      if (!grid) return;
      grid.addEventListener("click", (e) => {
        const card = e.target.closest(".ekskul-card");
        if (!card || card.disabled) return;
        handleToggleEkskul(card.dataset.sesi, card.dataset.id);
      });
    });

    const btnLanjut = $("btn-lanjut-pilih");
    if (btnLanjut) {
      btnLanjut.addEventListener("click", () => {
        if (state.selectedStudent) goStep(2);
      });
    }

    const btnGantiNama = $("btn-ganti-nama");
    if (btnGantiNama) btnGantiNama.addEventListener("click", () => goStep(1));

    const btnKembaliNama = $("btn-kembali-nama");
    if (btnKembaliNama)
      btnKembaliNama.addEventListener("click", () => goStep(1));

    const btnSimpan = $("btn-simpan-pilihan");
    if (btnSimpan) btnSimpan.addEventListener("click", simpanPilihan);

    const btnCetak = $("btn-cetak-bukti");
    if (btnCetak) btnCetak.addEventListener("click", () => window.print());

    const btnSelesai = $("btn-selesai");
    if (btnSelesai) btnSelesai.addEventListener("click", finishSelection);

    const btnKembaliBukti = $("btn-kembali-bukti");
    if (btnKembaliBukti) {
      btnKembaliBukti.addEventListener("click", () => goStep(3));
    }

    const agreeCb = $("agree-commitment");
    if (agreeCb) {
      agreeCb.addEventListener("change", () => {
        showAlert("pilihan-alert", "");
        const commitBox = $("commitment-box");
        if (commitBox && agreeCb.checked) {
          commitBox.classList.remove("is-invalid");
        }
        updateSelectionSummary();
      });
    }
  }

  Object.assign(window, {
    goStep,
    resetFormSiswa,
    simpanPilihan,
    finishSelection,
  });

  document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    updateStepper(1);
    loadAppInfo();
  });
})();
