let adminToken = null;
let dashboardData = null;

function showLoader(msg) {
  document.getElementById('loader-text').textContent = msg || 'Memproses...';
  document.getElementById('global-loader').classList.remove('hidden');
}
function hideLoader() { document.getElementById('global-loader').classList.add('hidden'); }
function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
}
async function apiPost(body) {
  const res = await fetch(API_BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });
  return res.json();
}

async function adminLogin() {
  const pin = document.getElementById('admin-pin-input').value.trim();
  const err = document.getElementById('admin-login-err');
  err.classList.add('hidden');
  showLoader('Memverifikasi PIN...');
  try {
    const res = await apiPost({ action: 'admin_login', pin });
    hideLoader();
    if (!res.ok) { err.textContent = res.message; err.classList.remove('hidden'); return; }
    adminToken = res.token;
    document.getElementById('admin-login-card').classList.add('hidden');
    document.getElementById('admin-app').classList.remove('hidden');
    loadDashboard();
  } catch (e) {
    hideLoader();
    err.textContent = 'Gagal terhubung ke server API.';
    err.classList.remove('hidden');
  }
}

async function adminDoLogout() {
  try { await apiPost({ action: 'admin_logout', token: adminToken }); } catch (e) {}
  adminToken = null;
  location.reload();
}

async function loadDashboard() {
  showLoader('Memuat statistik...');
  try {
    const res = await apiPost({ action: 'admin_dashboard', token: adminToken });
    hideLoader();
    if (!res.ok) return alert(res.message || 'Gagal memuat dashboard');
    dashboardData = res;
    const st = res.statistik;
    document.getElementById('stats-grid').innerHTML = `
      <div class="stat-box"><div class="num">${st.totalSiswaAktif}</div><div class="lbl">Total Siswa Aktif</div></div>
      <div class="stat-box"><div class="num">${st.sudahMemilih}</div><div class="lbl">Sudah Memilih</div></div>
      <div class="stat-box"><div class="num">${st.belumMemilih}</div><div class="lbl">Belum Memilih</div></div>
      <div class="stat-box"><div class="num">${st.persenPartisipasi}%</div><div class="lbl">Partisipasi</div></div>
      <div class="stat-box"><div class="num">${st.totalPagi}</div><div class="lbl">Pilihan Pagi</div></div>
      <div class="stat-box"><div class="num">${st.totalSiang}</div><div class="lbl">Pilihan Siang</div></div>
    `;
    const b = document.getElementById('admin-reg-badge');
    b.textContent = 'STATUS: ' + res.statusInfo.label;
    b.className = 'status-pill ' + (res.statusInfo.isOpen ? 'pill-green' : 'pill-red');
    document.getElementById('set-status').value = res.pengaturan.STATUS_PENDAFTARAN || 'BUKA';
    document.getElementById('set-koreksi').value = res.pengaturan.FITUR_KOREKSI || 'AKTIF';
    document.getElementById('set-mulai').value = res.pengaturan.TANGGAL_MULAI || '';
    document.getElementById('set-selesai').value = res.pengaturan.TANGGAL_SELESAI || '';
    renderRekap();
    renderSiswa();
  } catch (e) {
    hideLoader();
    alert('Sesi berakhir atau gagal menghubungi API.');
  }
}

function showTab(id, btn) {
  document.querySelectorAll('.admin-tab').forEach(el => el.classList.add('hidden'));
  document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));
  document.getElementById(id).classList.remove('hidden');
  btn.classList.add('active');
}

function renderRekap() {
  if (!dashboardData) return;
  const f = document.getElementById('filter-sesi').value;
  const rows = dashboardData.rekapEkskul.filter(e => !f || e.sesi === f);
  document.getElementById('tbody-rekap').innerHTML = rows.map(e => {
    const nextSt = e.status === 'AKTIF' ? 'NONAKTIF' : 'AKTIF';
    return `<tr><td><strong>${escapeHtml(e.nama)}</strong></td><td>${escapeHtml(e.sesi)}</td><td>${e.jumlah}</td><td>${e.persen}%</td>
      <td><span class="status-pill ${e.status === 'AKTIF' ? 'pill-green' : 'pill-red'}">${e.status}</span></td>
      <td><button class="btn btn-outline btn-sm" onclick="toggleEkskul('${e.id}','${nextSt}')">${nextSt}</button></td></tr>`;
  }).join('');
}

function renderSiswa() {
  if (!dashboardData) return;
  const q = document.getElementById('admin-search-siswa').value.trim().toLowerCase();
  const fs = document.getElementById('admin-filter-status').value;
  const rows = dashboardData.dataSiswa.filter(s => {
    if (q && !s.nama.toLowerCase().includes(q) && !s.kelas.toLowerCase().includes(q)) return false;
    if (fs === 'SUDAH' && !s.sudahMemilih) return false;
    if (fs === 'BELUM' && s.sudahMemilih) return false;
    return true;
  });
  document.getElementById('tbody-siswa').innerHTML = rows.slice(0, 200).map(s => `
    <tr><td>${escapeHtml(s.nama)}</td><td>${escapeHtml(s.kelas)}</td>
    <td><span class="status-pill ${s.sudahMemilih ? 'pill-green' : 'pill-amber'}">${s.sudahMemilih ? 'Sudah' : 'Belum'}</span></td>
    <td>${escapeHtml(s.pagi)}</td><td>${escapeHtml(s.siang)}</td><td>${escapeHtml(s.waktu)}</td></tr>
  `).join('');
}

async function toggleEkskul(idEkskul, newStatus) {
  if (!confirm(`Ubah status ${idEkskul} menjadi ${newStatus}?`)) return;
  showLoader('Memperbarui...');
  const res = await apiPost({ action: 'admin_toggle_ekskul', token: adminToken, idEkskul, newStatus });
  hideLoader();
  alert(res.message);
  loadDashboard();
}

async function savePengaturan() {
  const updates = {
    STATUS_PENDAFTARAN: document.getElementById('set-status').value,
    FITUR_KOREKSI: document.getElementById('set-koreksi').value,
    TANGGAL_MULAI: document.getElementById('set-mulai').value.trim(),
    TANGGAL_SELESAI: document.getElementById('set-selesai').value.trim()
  };
  showLoader('Menyimpan...');
  const res = await apiPost({ action: 'admin_settings', token: adminToken, updates });
  hideLoader();
  alert(res.message);
  loadDashboard();
}

async function doBackup() {
  showLoader('Membuat backup...');
  const res = await apiPost({ action: 'admin_backup', token: adminToken });
  hideLoader();
  alert(res.ok ? 'Backup berhasil: ' + res.name : res.message);
}

function exportCsv(type) {
  if (!dashboardData) return;
  let csv = '';
  if (type === 'rekap') {
    csv = 'ID,Nama Ekskul,Sesi,Jam,Jumlah,Persen,Status
' +
      dashboardData.rekapEkskul.map(e => `"${e.id}","${e.nama}","${e.sesi}","${e.jam}",${e.jumlah},${e.persen},"${e.status}"`).join('
');
  } else if (type === 'belum') {
    csv = 'ID Siswa,Nama,Kelas
' +
      dashboardData.dataSiswa.filter(s => !s.sudahMemilih).map(s => `"${s.id}","${s.nama}","${s.kelas}"`).join('
');
  } else {
    csv = 'ID Siswa,Nama,Kelas,Status,Pagi,Siang,Waktu Submit
' +
      dashboardData.dataSiswa.map(s => `"${s.id}","${s.nama}","${s.kelas}","${s.sudahMemilih ? 'Sudah' : 'Belum'}","${s.pagi}","${s.siang}","${s.waktu}"`).join('
');
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = `ekskul_${type}_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
}
