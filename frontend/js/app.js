const API = '/api/licensure';

let allRows = [];
let sortKey = 'region';
let sortAsc = true;
let deleteTgt = null;
let selectedFile = null;

window.addEventListener('DOMContentLoaded', () => {
  loadRegions();
  loadData();
});

function showView(id) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`view-${id}`).classList.add('active');
  document.getElementById(`tab-${id}`)?.classList.add('active');
  if (id === 'dashboard') loadDashboard();
}

function toast(msg, type = 'ok') {
  const el = document.getElementById('toast');
  el.className = type;
  el.textContent = msg;
  setTimeout(() => { el.className = ''; }, 3000);
}

function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
});

async function loadRegions() {
  try {
    const regions = await (await fetch(`${API}/regions`)).json();
    const sel = document.getElementById('regionSelect');
    const cur = sel.value;
    sel.innerHTML = '<option value="">All Regions</option>' +
      regions.map(r => `<option value="${r}" ${r === cur ? 'selected' : ''}>${r}</option>`).join('');
  } catch {}
}

async function loadData() {
  showLoading();
  try {
    const selected = document.getElementById('regionSelect').value;
    let rows;
    if (selected) {
      rows = await (await fetch(`${API}/${encodeURIComponent(selected)}`)).json();
    } else {
      const regions = await (await fetch(`${API}/regions`)).json();
      rows = [];
      for (const r of regions) {
        const data = await (await fetch(`${API}/${encodeURIComponent(r)}`)).json();
        rows.push(...data);
      }
    }
    allRows = rows.filter(r => r && r.region && Number.isFinite(Number(r.year)) && Number.isFinite(Number(r.percentage)));
    updateKPIs(allRows);
    renderLatestSnapshot(allRows);
    renderNationalTrend(allRows);
    filterTable();
  } catch {
    document.getElementById('dataTbody').innerHTML = `<tr><td colspan="5" class="loading-cell">Failed to load data.</td></tr>`;
  }
}

function showLoading() {
  document.getElementById('dataTbody').innerHTML = `<tr><td colspan="5" class="loading-cell">Loading...</td></tr>`;
}

function updateKPIs(rows) {
  document.getElementById('kpiRecords').textContent = rows.length.toLocaleString();
  document.getElementById('kpiRegions').textContent = new Set(rows.map(r => r.region)).size;
  const avg = rows.length ? (rows.reduce((s, r) => s + Number(r.percentage), 0) / rows.length).toFixed(1) : '—';
  document.getElementById('kpiAvg').textContent = avg === '—' ? avg : `${avg}%`;
  const years = rows.map(r => Number(r.year));
  document.getElementById('kpiLatest').textContent = years.length ? Math.max(...years) : '—';
}

function renderLatestSnapshot(rows) {
  const year = Math.max(...rows.map(r => Number(r.year)));
  document.getElementById('snapshotYear').textContent = year;
  const latest = rows
    .filter(r => Number(r.year) === year && r.region !== 'PHILIPPINES')
    .sort((a, b) => Number(b.percentage) - Number(a.percentage))
    .slice(0, 6);

  document.getElementById('snapshotList').innerHTML = latest.map((r, i) => {
    const pct = Number(r.percentage);
    return `
      <div class="snapshot-row">
        <div>
          <div><span class="rank-badge">#${i + 1}</span> <strong>${escapeHtml(r.region)}</strong></div>
        </div>
        <div class="mini-track"><div class="mini-fill" style="width:${Math.min(pct, 100)}%"></div></div>
        <div class="pct-val">${pct.toFixed(1)}%</div>
      </div>`;
  }).join('') || '<p class="muted">No latest snapshot available.</p>';
}

function renderNationalTrend(rows) {
  const national = rows
    .filter(r => r.region === 'PHILIPPINES')
    .sort((a, b) => Number(a.year) - Number(b.year));

  if (!national.length) {
    document.getElementById('nationalTrend').innerHTML = '<p class="muted">No national data found.</p>';
    document.getElementById('nationalSummary').textContent = 'National summary unavailable.';
    return;
  }

  const max = Math.max(...national.map(r => Number(r.percentage)), 1);
  document.getElementById('nationalTrend').innerHTML = `
    <div class="sparkline">
      ${national.map(r => `<div class="spark-bar" title="${r.year}: ${Number(r.percentage).toFixed(1)}%" style="height:${(Number(r.percentage) / max) * 100}%"></div>`).join('')}
    </div>`;

  const first = Number(national[0].percentage);
  const last = Number(national[national.length - 1].percentage);
  const diff = (last - first).toFixed(1);
  const cls = diff >= 0 ? 'up' : 'down';
  document.getElementById('nationalSummary').innerHTML = `From ${national[0].year} to ${national[national.length - 1].year}, the national licensure passing rate changed by <span class="delta ${cls}">${diff >= 0 ? '+' : ''}${diff} percentage points</span>.`;
}

function filterTable() {
  const search = (document.getElementById('searchInput').value || '').toLowerCase();
  const yearFrom = parseInt(document.getElementById('yearFrom').value) || 0;
  const yearTo = parseInt(document.getElementById('yearTo').value) || 9999;

  let data = allRows.filter(r => {
    const region = (r.region || '').toLowerCase();
    const year = Number(r.year);
    return (!search || region.includes(search)) && year >= yearFrom && year <= yearTo;
  });

  data.sort((a, b) => {
    const av = a[sortKey];
    const bv = b[sortKey];
    if (typeof av === 'number' || !isNaN(Number(av))) {
      return sortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av);
    }
    return sortAsc
      ? String(av).localeCompare(String(bv))
      : String(bv).localeCompare(String(av));
  });

  renderTable(data);
}

function sortBy(key) {
  if (sortKey === key) sortAsc = !sortAsc;
  else {
    sortKey = key;
    sortAsc = true;
  }

  document.querySelectorAll('thead th').forEach(th => {
    th.classList.remove('sort-asc', 'sort-desc');
    if (th.dataset.key === key) th.classList.add(sortAsc ? 'sort-asc' : 'sort-desc');
  });

  filterTable();
}

function clearFilters() {
  document.getElementById('searchInput').value = '';
  document.getElementById('yearFrom').value = '';
  document.getElementById('yearTo').value = '';
  document.getElementById('regionSelect').value = '';
  loadData();
}

function getTier(pct) {
  if (pct >= 50) return { label: 'High', cls: 'tier-high' };
  if (pct >= 30) return { label: 'Developing', cls: 'tier-mid' };
  return { label: 'Needs Support', cls: 'tier-low' };
}

function renderTable(data) {
  const tbody = document.getElementById('dataTbody');
  document.getElementById('tableCount').textContent = `${data.length} record${data.length !== 1 ? 's' : ''}`;
  document.getElementById('footerCount').textContent = `${data.length} record${data.length !== 1 ? 's' : ''} shown`;

  if (!data.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="loading-cell">No records found.</td></tr>`;
    return;
  }

  tbody.innerHTML = data.map(r => {
    const pct = Number(r.percentage);
    const tier = getTier(pct);
    return `
      <tr>
        <td><strong>${escapeHtml(r.region)}</strong></td>
        <td>${r.year}</td>
        <td>
          <div class="pct-bar">
            <div class="bar-track"><div class="bar-fill" style="width:${Math.min(pct, 100)}%"></div></div>
            <span class="pct-val">${pct.toFixed(1)}%</span>
          </div>
        </td>
        <td><span class="tier-badge ${tier.cls}">${tier.label}</span></td>
        <td>
          <button class="btn btn-secondary btn-sm" onclick="openEdit('${escapeAttr(r.region)}', ${r.year}, ${r.percentage})">Edit</button>
          <button class="btn btn-danger btn-sm" onclick="openDeleteModal('${escapeAttr(r.region)}', ${r.year})">Delete</button>
        </td>
      </tr>`;
  }).join('');
}

function openAddModal() {
  document.getElementById('addRegion').value = '';
  document.getElementById('addYear').value = '';
  document.getElementById('addPct').value = '';
  openModal('addModal');
}

async function saveAdd() {
  const region = document.getElementById('addRegion').value.trim();
  const year = parseInt(document.getElementById('addYear').value);
  const percentage = parseFloat(document.getElementById('addPct').value);
  if (!region || !year || isNaN(percentage)) return toast('All fields are required.', 'err');

  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ region, year, percentage })
  });
  const data = await res.json();
  if (!res.ok) return toast(data.message || 'Failed to add record.', 'err');
  closeModal('addModal');
  toast('Record added.');
  loadRegions();
  loadData();
}

function openEdit(region, year, pct) {
  document.getElementById('editOrigRegion').value = region;
  document.getElementById('editOrigYear').value = year;
  document.getElementById('editRegion').value = region;
  document.getElementById('editYear').value = year;
  document.getElementById('editPct').value = pct;
  openModal('editModal');
}

async function saveEdit() {
  const origRegion = document.getElementById('editOrigRegion').value;
  const origYear = parseInt(document.getElementById('editOrigYear').value);
  const region = document.getElementById('editRegion').value.trim();
  const year = parseInt(document.getElementById('editYear').value);
  const percentage = parseFloat(document.getElementById('editPct').value);

  if (!region || !year || isNaN(percentage)) return toast('All fields are required.', 'err');

  try {
    if (origRegion !== region || origYear !== year) {
      await fetch(`${API}/${encodeURIComponent(origRegion)}/${origYear}`, { method: 'DELETE' });
      await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ region, year, percentage })
      });
    } else {
      await fetch(`${API}/${encodeURIComponent(region)}/${year}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ percentage })
      });
    }
    closeModal('editModal');
    toast('Record updated.');
    loadRegions();
    loadData();
  } catch {
    toast('Update failed.', 'err');
  }
}

function openDeleteModal(region, year) {
  deleteTgt = { region, year };
  document.getElementById('deleteLabel').textContent = `${region} — ${year}`;
  openModal('deleteModal');
}

async function confirmDelete() {
  if (!deleteTgt) return;
  const { region, year } = deleteTgt;
  const res = await fetch(`${API}/${encodeURIComponent(region)}/${year}`, { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) return toast(data.message || 'Delete failed.', 'err');
  closeModal('deleteModal');
  toast('Record deleted.');
  loadRegions();
  loadData();
}

function onFileChange(e) {
  if (e.target.files[0]) setFile(e.target.files[0]);
}

function handleDrop(e) {
  e.preventDefault();
  document.getElementById('dropZone').classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (file?.name.endsWith('.csv')) setFile(file);
  else toast('Please use a CSV file.', 'err');
}

function setFile(file) {
  selectedFile = file;
  document.getElementById('fileName').textContent = `Selected: ${file.name}`;
  document.getElementById('importBtn').disabled = false;
}

async function doImport() {
  if (!selectedFile) return;
  const btn = document.getElementById('importBtn');
  const txt = document.getElementById('importBtnText');
  btn.disabled = true;
  txt.textContent = 'Importing...';

  try {
    const text = await selectedFile.text();
    const res = await fetch(`${API}/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv: text })
    });
    const data = await res.json();
    const el = document.getElementById('importResult');
    if (!res.ok) {
      el.innerHTML = `<div class="status-msg error">${data.message || 'Import failed.'}</div>`;
      toast('Import failed.', 'err');
    } else {
      el.innerHTML = `<div class="status-msg success">${data.message}</div>`;
      toast('Dataset imported.');
      loadRegions();
      loadData();
    }
  } catch {
    document.getElementById('importResult').innerHTML = `<div class="status-msg error">Import failed.</div>`;
  }

  btn.disabled = false;
  txt.textContent = 'Import CSV';
}

async function loadDashboard() {
  try {
    const regions = await (await fetch(`${API}/regions`)).json();
    let rows = [];
    for (const r of regions) {
      const data = await (await fetch(`${API}/${encodeURIComponent(r)}`)).json();
      rows.push(...data);
    }

    rows = rows.filter(r => r && r.region && !isNaN(Number(r.year)) && !isNaN(Number(r.percentage)));
    const years = rows.map(r => Number(r.year));
    const latestYear = Math.max(...years);
    const onlyRegions = rows.filter(r => r.region !== 'PHILIPPINES');

    document.getElementById('dbTotal').textContent = rows.length.toLocaleString();
    document.getElementById('dbRegions').textContent = new Set(onlyRegions.map(r => r.region)).size;
    document.getElementById('dbAvg').textContent = `${(rows.reduce((s, r) => s + Number(r.percentage), 0) / rows.length).toFixed(1)}%`;
    document.getElementById('dbYears').textContent = `${Math.min(...years)}–${latestYear}`;

    const latestRows = onlyRegions.filter(r => Number(r.year) === latestYear).sort((a, b) => Number(b.percentage) - Number(a.percentage));
    const top = latestRows.slice(0, 5);
    const bottom = [...latestRows].slice(-5).reverse();

    document.getElementById('dbTopBody').innerHTML = top.map((r, i) => `<tr><td>${i + 1}</td><td><strong>${escapeHtml(r.region)}</strong></td><td>${r.year}</td><td>${Number(r.percentage).toFixed(1)}%</td></tr>`).join('');
    document.getElementById('dbBottomBody').innerHTML = bottom.map((r, i) => `<tr><td>${i + 1}</td><td><strong>${escapeHtml(r.region)}</strong></td><td>${r.year}</td><td>${Number(r.percentage).toFixed(1)}%</td></tr>`).join('');

    const regionMap = {};
    onlyRegions.forEach(r => {
      if (!regionMap[r.region]) regionMap[r.region] = { sum: 0, count: 0, firstYear: Number(r.year), lastYear: Number(r.year), firstVal: Number(r.percentage), lastVal: Number(r.percentage) };
      const item = regionMap[r.region];
      item.sum += Number(r.percentage);
      item.count += 1;
      if (Number(r.year) < item.firstYear) { item.firstYear = Number(r.year); item.firstVal = Number(r.percentage); }
      if (Number(r.year) > item.lastYear) { item.lastYear = Number(r.year); item.lastVal = Number(r.percentage); }
    });

    const avgData = Object.entries(regionMap)
      .map(([region, v]) => ({ region, avg: Number((v.sum / v.count).toFixed(1)) }))
      .sort((a, b) => b.avg - a.avg);

    const maxAvg = Math.max(...avgData.map(d => d.avg), 1);
    document.getElementById('dbChart').innerHTML = avgData.map(d => `
      <div class="chart-row">
        <div>${escapeHtml(d.region)}</div>
        <div class="chart-track"><div class="chart-fill" style="width:${(d.avg / maxAvg) * 100}%"></div></div>
        <div><strong>${d.avg}%</strong></div>
      </div>`).join('');

    const changes = Object.entries(regionMap)
      .map(([region, v]) => ({ region, delta: Number((v.lastVal - v.firstVal).toFixed(1)), firstYear: v.firstYear, lastYear: v.lastYear }))
      .sort((a, b) => b.delta - a.delta);

    const improved = changes.slice(0, 3);
    const declined = [...changes].slice(-3).reverse();

    document.getElementById('changeList').innerHTML = [...improved, ...declined].map(item => `
      <div class="change-row">
        <div>
          <strong>${escapeHtml(item.region)}</strong><br>
          <span class="muted">${item.firstYear} to ${item.lastYear}</span>
        </div>
        <div class="${item.delta >= 0 ? 'delta up' : 'delta down'}">${item.delta >= 0 ? '+' : ''}${item.delta}</div>
        <div>${item.delta >= 0 ? 'Improved' : 'Declined'}</div>
      </div>`).join('');

  } catch {
    toast('Failed to load dashboard.', 'err');
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function escapeAttr(text) {
  return String(text).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"');
}