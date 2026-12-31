let appInfo = null;
let selectedStudent = null;
let chosenPagi = null;
let chosenSiang = null;
let searchTimer = null;

function showLoader(msg) {
  document.getElementById('loader-text').textContent = msg || 'Memproses...';
  document.getElementById('global-loader').classList.remove('hidden');
}
function hideLoader() { document.getElementById('global-loader').classList.add('hidden'); }
function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
}

async function apiGet(params) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${API_BASE_URL}?${qs}`);
  return res.json();
}
async function apiPost(body) {
  const res = await fetch(API_BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });
  return res.json();
}

document.addEventListener('DOMContentLoaded', async () => {
  showLoader('Memuat informasi pendaftaran...');
  try {
    const json = await apiGet({ action: 'info' });
    hideLoader();
    if (!json.ok) throw new Error(json.message);
    appInfo = json.data;
    document.getElementById('app-title').textContent = (appInfo.namaAplikasi + ' ' + appInfo.semester).toUpperCase();
    document.getElementById('app-period').textContent = `TA ${appInfo.tahunAjaran} • ${appInfo.tanggalMulai} s.d. ${appInfo.tanggalSelesai} WIB`;
    document.getElementById('rule-correction').textContent = appInfo.bolehGanti
      ? 'Siswa diizinkan mengganti pilihan selama periode pendaftaran dibuka.'
      : 'Pilihan hanya dapat dikirim 1 kali dan terkunci setelah terkirim.';
    document.getElementById('app-status-badge').textContent = 'STATUS: ' + appInfo.status.label;
    if (!appInfo.status.isOpen) {
      document.getElementById('btn-start').disabled = true;
      const m = document.getElementById('home-closed-msg');
      m.textContent = appInfo.status.reason;
      m.classList.remove('hidden');
    }
    renderEkskulCards();
  } catch (e) {
    hideLoader();
    alert('Gagal memuat data dari server API.');
  }
});

function goStep(step) {
  ['home', 'identity', 'select', 'confirm', 'done'].forEach(s => {
    document.getElementById('step-' + s).classList.add('hidden');
  });
  document.getElementById('step-' + step).classList.remove('hidden');
}

function debouncedSearch() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(doSearchStudents, 300);
}

async function doSearchStudents() {
  const q = document.getElementById('search-input').value.trim();
  const box = document.getElementById('search-results');
  if (q.length < 2) { box.innerHTML = ''; return; }
  box.innerHTML = '<p class="text-muted">Mencari...</p>';
  try {
    const res = await apiGet({ action: 'search', q });
    if (!res.results || res.results.length === 0) {
      box.innerHTML = '<p class="text-muted">Nama/kelas tidak ditemukan.</p>';
      return;
    }
    box.innerHTML = res.results.map(s => {
      let pill = '<span class="status-pill pill-green">Pilih</span>';
      if (s.sudahMemilih) {
        pill = s.bolehGanti
          ? '<span class="status-pill pill-amber">Ganti Pilihan</span>'
          : '<span class="status-pill pill-amber">Sudah Memilih</span>';
      }
      return `<div class="student-item" onclick='pickStudent(${JSON.stringify(s).replace(/'/g, "&#39;")})'>
        <div><strong>${escapeHtml(s.nama)}</strong><div class="text-muted">Kelas ${escapeHtml(s.kelas)}</div></div>
        ${pill}
      </div>`;
    }).join('');
  } catch (e) {
    box.innerHTML = '<p class="text-muted">Gagal mencari data. Coba lagi.</p>';
  }
}

function pickStudent(s) {
  if (s.sudahMemilih && !s.bolehGanti) {
    alert(`Anda (${s.nama}) sudah pernah memilih.
Pagi: ${s.infoPilihan.pagi || '-'}
Siang: ${s.infoPilihan.siang || '-'}`);
    return;
  }
  selectedStudent = s;
  chosenPagi = null;
  chosenSiang = null;
  if (s.sudahMemilih && s.infoPilihan && appInfo) {
    if (s.infoPilihan.idPagi) chosenPagi = appInfo.ekskulPagi.find(e => e.id === s.infoPilihan.idPagi) || null;
    if (s.infoPilihan.idSiang) chosenSiang = appInfo.ekskulSiang.find(e => e.id === s.infoPilihan.idSiang) || null;
    const b = document.getElementById('existing-choice-banner');
    b.innerHTML = `<strong>Mode Ganti Pilihan:</strong> Sebelumnya — Pagi: <b>${escapeHtml(s.infoPilihan.pagi || '-')}</b>, Siang: <b>${escapeHtml(s.infoPilihan.siang || '-')}</b>.`;
    b.classList.remove('hidden');
  } else {
    document.getElementById('existing-choice-banner').classList.add('hidden');
  }
  document.getElementById('selected-student-label').textContent = `Siswa: ${s.nama} — Kelas ${s.kelas}`;
  renderEkskulCards();
  updateCounter();
  goStep('select');
}

function renderEkskulCards() {
  if (!appInfo) return;
  document.getElementById('grid-pagi').innerHTML = appInfo.ekskulPagi.map(e =>
    `<div class="ekskul-card ${chosenPagi && chosenPagi.id === e.id ? 'selected' : ''}" onclick='toggleEkskul("PAGI", ${JSON.stringify(e)})'>
      <div class="title">${escapeHtml(e.nama)}</div><div class="time">${escapeHtml(e.jam)}</div>
    </div>`
  ).join('');
  document.getElementById('grid-siang').innerHTML = appInfo.ekskulSiang.map(e =>
    `<div class="ekskul-card ${chosenSiang && chosenSiang.id === e.id ? 'selected' : ''}" onclick='toggleEkskul("SIANG", ${JSON.stringify(e)})'>
      <div class="title">${escapeHtml(e.nama)}</div><div class="time">${escapeHtml(e.jam)}</div>
    </div>`
  ).join('');
}

function toggleEkskul(sesi, obj) {
  if (sesi === 'PAGI') chosenPagi = (chosenPagi && chosenPagi.id === obj.id) ? null : obj;
  else chosenSiang = (chosenSiang && chosenSiang.id === obj.id) ? null : obj;
  renderEkskulCards();
  updateCounter();
}

function updateCounter() {
  const jml = (chosenPagi ? 1 : 0) + (chosenSiang ? 1 : 0);
  document.getElementById('counter-indicator').textContent = `Pilihan saat ini: ${jml} dari maks. 2 (Wajib min. 1)`;
}

function goToConfirm() {
  if (!chosenPagi && !chosenSiang) return alert('Silakan pilih minimal 1 ekstrakurikuler.');
  document.getElementById('confirm-warning').innerHTML = (selectedStudent && selectedStudent.sudahMemilih)
    ? '<strong>Konfirmasi Ganti Pilihan:</strong> Pilihan lama akan ditandai <em>DIGANTI</em> dan diganti dengan pilihan baru berikut.'
    : '<strong>Perhatian:</strong> Pastikan pilihan Anda sudah sesuai sebelum menekan KIRIM PILIHAN.';
  document.getElementById('confirm-summary').innerHTML = `
    <p><strong>Nama:</strong> ${escapeHtml(selectedStudent.nama)}</p>
    <p><strong>Kelas:</strong> ${escapeHtml(selectedStudent.kelas)}</p>
    <p><strong>Sesi Pagi:</strong> ${chosenPagi ? escapeHtml(chosenPagi.nama + ' (' + chosenPagi.jam + ')') : 'Tidak memilih'}</p>
    <p><strong>Sesi Siang:</strong> ${chosenSiang ? escapeHtml(chosenSiang.nama + ' (' + chosenSiang.jam + ')') : 'Tidak memilih'}</p>
  `;
  goStep('confirm');
}

async function submitChoice() {
  const btn = document.getElementById('btn-submit');
  btn.disabled = true;
  showLoader('Menyimpan pilihan Anda...');
  try {
    const res = await apiPost({
      action: 'submit',
      payload: {
        idSiswa: selectedStudent.idSiswa,
        idPagi: chosenPagi ? chosenPagi.id : '',
        idSiang: chosenSiang ? chosenSiang.id : ''
      }
    });
    hideLoader();
    btn.disabled = false;
    if (!res.ok) return alert(res.message);
    const t = res.transaksi;
    document.getElementById('done-heading').textContent = res.isReplacement
      ? 'Pilihan ekstrakurikuler Anda berhasil diperbarui!'
      : 'Terima kasih, pilihan Anda telah tercatat!';
    document.getElementById('done-summary').innerHTML = `
      <p><strong>No. Transaksi:</strong> ${escapeHtml(t.idTransaksi)}</p>
      <p><strong>Nama:</strong> ${escapeHtml(t.nama)} (${escapeHtml(t.kelas)})</p>
      <p><strong>Pagi:</strong> ${escapeHtml(t.pagi)}</p>
      <p><strong>Siang:</strong> ${escapeHtml(t.siang)}</p>
      <p><strong>Waktu Kirim:</strong> ${escapeHtml(t.waktu)}</p>
    `;
    goStep('done');
  } catch (e) {
    hideLoader();
    btn.disabled = false;
    alert('Koneksi terputus. Silakan coba lagi.');
  }
}
