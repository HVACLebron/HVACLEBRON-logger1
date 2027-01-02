const PT_CHARTS = {
  'R-404A': {
    type: 'single',
    points: [
      [-20, -40], [-10, -29], [0, -19], [10, -9], [20, 0], [30, 8],
      [40, 15], [50, 21], [60, 27], [70, 32], [80, 37], [90, 42],
      [100, 46], [120, 54], [140, 62], [160, 68], [180, 74], [200, 80],
      [220, 85], [240, 90], [260, 95], [280, 99], [300, 103], [320, 107],
      [340, 111], [360, 115], [380, 118], [400, 122], [420, 125], [440, 128]
    ].map(([t, p]) => [p, t])
  },
  'R-410A': {
    type: 'single',
    points: [
      [10, -40], [24, -20], [36, -10], [48, 0], [63, 10], [78, 20],
      [97, 30], [118, 40], [143, 50], [170, 60], [201, 70], [236, 80],
      [274, 90], [317, 100], [365, 110], [418, 120], [477, 130], [541, 140]
    ]
  },
  'R-134a': {
    type: 'single',
    points: [
      [-14.7, -40], [-6.3, -30], [0, -15], [6.5, 0], [11.9, 10], [18.4, 20],
      [26.1, 30], [35.0, 40], [45.4, 50], [57.4, 60], [71.1, 70], [86.7, 80],
      [104.3, 90], [124.1, 100], [146.3, 110], [171.1, 120], [198.6, 130], [229.1, 140]
    ]
  },
  'R-448A': {
    type: 'glide',
    dew: [
      [5, -30], [12, -20], [20, -10], [30, 0], [41, 10], [54, 20],
      [69, 30], [86, 40], [106, 50], [129, 60], [154, 70], [183, 80],
      [215, 90], [250, 100], [290, 110], [334, 120], [383, 130], [437, 140]
    ],
    bubble: [
      [5, -40], [12, -30], [20, -20], [30, -10], [41, 0], [54, 10],
      [69, 20], [86, 30], [106, 40], [129, 50], [154, 60], [183, 70],
      [215, 80], [250, 90], [290, 100], [334, 110], [383, 120], [437, 130]
    ]
  },
  'R-22': {
    type: 'single',
    points: [
      [0, -40], [4.9, -30], [10.2, -20], [16.5, -10], [24.0, 0], [32.8, 10],
      [43.0, 20], [54.9, 30], [68.5, 40], [84.0, 50], [101.6, 60], [121.4, 70],
      [143.6, 80], [168.4, 90], [195.9, 100], [226.4, 110], [260.0, 120], [296.8, 130], [337.1, 140]
    ]
  }
};
PT_CHARTS['R-404A'].points.sort((a, b) => a[0] - b[0]);

function lookupSatTemp(refrigerant, psig, mode = 'suction') {
  if (refrigerant === 'Manual' || !PT_CHARTS[refrigerant] || psig === null || Number.isNaN(psig)) return null;
  const chart = PT_CHARTS[refrigerant];
  const pts = chart.type === 'glide' ? (mode === 'discharge' ? chart.bubble : chart.dew) : chart.points;
  if (psig <= pts[0][0]) return pts[0][1];
  if (psig >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p1, t1] = pts[i];
    const [p2, t2] = pts[i + 1];
    if (psig >= p1 && psig <= p2) return t1 + ((psig - p1) / (p2 - p1)) * (t2 - t1);
  }
  return null;
}

const WIRZ_COLS = [
  'Dirty / Iced Evap', 'Rest. TXV / Cap Tube', 'Low Charge', 'Compressor Valves',
  'Rest. After Receiver', 'Rest. Before Receiver', 'Dirty Condenser', 'Air in System', 'Overcharged'
];
const WIRZ_MARKS = {
  cond_HIGH: [6, 7, 8, 9], cond_LOW: [1, 2, 3, 4, 5], sc_HIGH: [6, 8, 9], sc_NORMAL: [1, 4, 5, 7],
  sc_LOW: [3], evap_HIGH: [5], evap_LOW: [1, 2, 3, 5, 6], sh_HIGH: [2, 3, 4, 5, 6], sg_BUBBLING: [3, 5, 6]
};
const WIRZ_DEVICE_MARKS = {
  FIXED: { sc_HIGH: [2], evap_HIGH: [7, 8, 9], sh_LOW: [2, 7, 8, 9], sg_FULL: [1, 2, 4, 5, 7, 8, 9] },
  TXV: { sc_NORMAL: [2], evap_NORMAL: [7, 8, 9], sh_NORMAL: [2, 7, 8, 9], sg_FULL: [1, 2, 4, 5, 7, 8, 9] }
};

function getMeteringConfig() {
  const raw = document.getElementById('metering-device').value;
  const [deviceType] = raw.split('|');
  const targetTD = parseFloat(document.getElementById('target-td').value);
  return { meteringDevice: deviceType || 'TXV', targetTD: Number.isFinite(targetTD) ? targetTD : 20 };
}

function handleMeteringChange() {
  const [, td] = document.getElementById('metering-device').value.split('|');
  if (td) document.getElementById('target-td').value = td;
  triggerDiagnosis();
}

function bandStatus(val, target, tol = 10) {
  if (val === null || val === undefined || Number.isNaN(val) || target === null || Number.isNaN(target)) return null;
  if (val > target + tol) return 'HIGH';
  if (val < target - tol) return 'LOW';
  return 'NORMAL';
}

function mapSightGlassForWirz(status) {
  if (status === 'Clear') return 'FULL';
  if (status === 'Flashing / Bubbles' || status === 'Empty') return 'BUBBLING';
  return null;
}

let lastDiagnosisSummary = 'Readings show no common fault issue — system looks clean';

function updateWirzTally(readings = {}) {
  const { meteringDevice, targetTD } = getMeteringConfig();
  document.getElementById('diagDeviceBadge').textContent = `${meteringDevice} • ${targetTD}°F TD`;
  const { condSatTemp, ambientTemp, liquidLineTemp, evapSatTemp, evapOutletTemp, evapTD, sightGlass = null } = readings;
  const sc = (condSatTemp !== null && liquidLineTemp !== null) ? condSatTemp - liquidLineTemp : null;
  const sh = (evapSatTemp !== null && evapOutletTemp !== null) ? evapOutletTemp - evapSatTemp : null;
  const expectedCond = ambientTemp !== null ? ambientTemp + 30 : null;

  const bands = {
    'Cond Temp': bandStatus(condSatTemp, expectedCond, 10),
    'Subcooling': sc === null || Number.isNaN(sc) ? null : sc > 20 ? 'HIGH' : sc < 5 ? 'LOW' : 'NORMAL',
    'Evap TD': bandStatus(evapTD, targetTD, 10),
    'Superheat': sh === null || Number.isNaN(sh) ? null : sh > 20 ? 'HIGH' : sh < 5 ? 'LOW' : 'NORMAL'
  };

  const activeKeys = [];
  if (bands['Cond Temp'] === 'HIGH') activeKeys.push('cond_HIGH');
  if (bands['Cond Temp'] === 'LOW') activeKeys.push('cond_LOW');
  if (bands['Subcooling']) activeKeys.push(`sc_${bands['Subcooling']}`);
  if (bands['Evap TD'] === 'HIGH') activeKeys.push('evap_HIGH');
  if (bands['Evap TD'] === 'LOW') activeKeys.push('evap_LOW');
  if (bands['Evap TD'] === 'NORMAL') activeKeys.push('evap_NORMAL');
  if (bands['Superheat'] === 'HIGH') activeKeys.push('sh_HIGH');
  if (bands['Superheat'] === 'LOW') activeKeys.push('sh_LOW');
  if (bands['Superheat'] === 'NORMAL') activeKeys.push('sh_NORMAL');
  if (sightGlass === 'FULL') activeKeys.push('sg_FULL');
  if (sightGlass === 'BUBBLING') activeKeys.push('sg_BUBBLING');

  const counts = Array(9).fill(0);
  for (const key of activeKeys) {
    for (const col of (WIRZ_MARKS[key] || [])) counts[col - 1]++;
    for (const col of (WIRZ_DEVICE_MARKS[meteringDevice]?.[key] || [])) counts[col - 1]++;
  }
  const ranked = counts.map((score, i) => ({ name: WIRZ_COLS[i], score })).sort((a, b) => b.score - a.score);
  renderWirzUI(bands, ranked, meteringDevice, targetTD);
}

function renderWirzUI(bands, ranked, meteringDevice, targetTD) {
  const pillClasses = {
    HIGH: 'bg-red-500/15 text-red-300 border border-red-500/40',
    LOW: 'bg-amber-500/15 text-amber-300 border border-amber-500/40',
    NORMAL: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
  };
  document.getElementById('diag-pills').innerHTML = Object.entries(bands)
    .filter(([, state]) => state !== null)
    .map(([label, state]) => `<span class="px-2.5 py-1 rounded-full text-xs font-mono font-semibold ${pillClasses[state]}">${label}: ${state}</span>`)
    .join('');

  const banner = document.getElementById('diag-banner');
  const tallyEl = document.getElementById('diag-tally');
  const top = ranked[0];
  const hasAbnormal = Object.values(bands).some((s) => s === 'HIGH' || s === 'LOW');
  const enteredCount = Object.values(bands).filter((s) => s !== null).length;

  if (!hasAbnormal || !top || top.score < 2) {
    banner.className = 'px-3.5 py-3 rounded-xl text-sm font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35';
    banner.textContent = enteredCount >= 3
      ? `Readings show no common fault issue — box is playing nice (${meteringDevice} · ${targetTD}°F TD).`
      : `So far so good — enter readings to check (${meteringDevice} · ${targetTD}°F TD).`;
    tallyEl.textContent = '';
    lastDiagnosisSummary = banner.textContent;
    return;
  }
  const ties = ranked.filter((r) => r.score === top.score);
  banner.className = 'px-3.5 py-3 rounded-xl text-sm font-semibold bg-red-500/15 text-red-300 border border-red-500/40';
  banner.textContent = ties.length === 1
    ? `Likely fault: ${top.name} (tally: ${top.score})`
    : `Possible tie: ${ties.map((t) => t.name).join(' / ')} (tally: ${top.score})`;
  lastDiagnosisSummary = banner.textContent;
  const nonZero = ranked.filter((r) => r.score > 0).slice(0, 3);
  tallyEl.textContent = 'Top tallies: ' + nonZero.map((r) => `${r.name} (${r.score})`).join(' · ');
}

const STORAGE_KEY = 'hvac_field_service_logs_v1';
let savedLogs = [], selectedBoxRange = '', selectedSightGlass = '', evapManualOverride = false, condManualOverride = false, confirmCallback = null, toastTimer = null;

window.addEventListener('DOMContentLoaded', () => {
  loadLogsFromStorage();
  updateSavedCountBadge();
  recalculateAll();
});

function loadLogsFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    savedLogs = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(savedLogs)) savedLogs = [];
  } catch (e) { savedLogs = []; }
}

function persistLogs() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(savedLogs));
    updateSavedCountBadge();
  } catch (e) { showToast('Storage full — export CSV to back up'); }
}

function updateSavedCountBadge() {
  document.getElementById('savedCountBadge').textContent = savedLogs.length;
}

function switchTab(tab) {
  const newBtn = document.getElementById('tabNewLog'), savedBtn = document.getElementById('tabSavedLogs');
  const newView = document.getElementById('viewNewLog'), savedView = document.getElementById('viewSavedLogs');
  if (tab === 'new') {
    newView.classList.remove('hidden'); savedView.classList.add('hidden');
    newBtn.className = 'py-2.5 px-3 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 bg-sky-500 text-slate-950 shadow-sm';
    savedBtn.className = 'py-2.5 px-3 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 text-slate-300 hover:text-white';
  } else {
    newView.classList.add('hidden'); savedView.classList.remove('hidden');
    savedBtn.className = 'py-2.5 px-3 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 bg-sky-500 text-slate-950 shadow-sm';
    newBtn.className = 'py-2.5 px-3 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 text-slate-300 hover:text-white';
    renderSavedLogs();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function getNum(id) {
  const val = document.getElementById(id).value;
  if (val === '' || val === null) return null;
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : null;
}

function fmtTemp(val) {
  return (val === null || !Number.isFinite(val)) ? '-- °F' : `${val.toFixed(1)} °F`;
}

function handleRefrigerantChange() {
  const ref = document.getElementById('refrigerantSelect').value;
  document.getElementById('headerRefBadge').textContent = ref;
  if (ref === 'Manual') { setOverrideState('evap', true); setOverrideState('cond', true); }
  else { if (!evapManualOverride) handleSuctionPressureInput(); if (!condManualOverride) handleDischargePressureInput(); }
  recalculateAll();
}

function setOverrideState(target, isManual) {
  if (target === 'evap') {
    evapManualOverride = isManual;
    const btn = document.getElementById('evapOverrideBtn');
    btn.textContent = isManual ? 'Manual' : 'Auto';
    btn.className = isManual
      ? 'text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300'
      : 'text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-steel-800 border border-steel-700 text-sky-400 hover:bg-steel-700';
  } else {
    condManualOverride = isManual;
    const btn = document.getElementById('condOverrideBtn');
    btn.textContent = isManual ? 'Manual' : 'Auto';
    btn.className = isManual
      ? 'text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300'
      : 'text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-steel-800 border border-steel-700 text-sky-400 hover:bg-steel-700';
  }
}

function toggleOverride(target) {
  const ref = document.getElementById('refrigerantSelect').value;
  if (ref === 'Manual') { showToast('Select a refrigerant for Auto PT'); return; }
  if (target === 'evap') { setOverrideState('evap', !evapManualOverride); if (!evapManualOverride) handleSuctionPressureInput(); }
  else { setOverrideState('cond', !condManualOverride); if (!condManualOverride) handleDischargePressureInput(); }
  recalculateAll();
}

function handleManualSatInput(target) {
  if (target === 'evap' && !evapManualOverride) setOverrideState('evap', true);
  else if (target === 'cond' && !condManualOverride) setOverrideState('cond', true);
  recalculateAll();
}

function handleSuctionPressureInput() {
  if (evapManualOverride) return;
  const sat = lookupSatTemp(document.getElementById('refrigerantSelect').value, getNum('suctionPressure'), 'suction');
  document.getElementById('evapTemp').value = sat !== null ? sat.toFixed(1) : '';
  recalculateAll();
}

function handleDischargePressureInput() {
  if (condManualOverride) return;
  const sat = lookupSatTemp(document.getElementById('refrigerantSelect').value, getNum('dischargePressure'), 'discharge');
  document.getElementById('condensingTemp').value = sat !== null ? sat.toFixed(1) : '';
  recalculateAll();
}

function selectBoxRange(range) {
  selectedBoxRange = (selectedBoxRange === range) ? '' : range;
  const labels = { LOW: 'LOW (-10~0°F)', MED: 'MED (35~40°F)', HIGH: 'HIGH (70~75°F)' };
  document.getElementById('boxRangeTagDisplay').textContent = selectedBoxRange ? labels[selectedBoxRange] : 'No range tagged';
  document.querySelectorAll('.range-btn').forEach((btn) => {
    btn.className = btn.dataset.range === selectedBoxRange
      ? 'range-btn py-2.5 px-2 rounded-xl border-2 border-sky-400 bg-sky-500/20 text-center transition-all shadow-sm'
      : 'range-btn py-2.5 px-2 rounded-xl border border-steel-700 bg-steel-900/70 text-center transition-all active:scale-95';
  });
}

function selectSightGlass(status) {
  selectedSightGlass = (selectedSightGlass === status) ? '' : status;
  document.querySelectorAll('.sight-btn').forEach((btn) => {
    btn.className = btn.dataset.sight === selectedSightGlass
      ? 'sight-btn py-2.5 px-2 rounded-xl border-2 border-emerald-400 bg-emerald-500/20 text-xs font-bold text-emerald-200 transition-all'
      : 'sight-btn py-2.5 px-2 rounded-xl border border-steel-700 bg-steel-900/70 text-xs font-semibold text-slate-300 transition-all';
  });
  triggerDiagnosis();
}

function triggerDiagnosis() {
  const boxTemp = getNum('boxTemp'), evapTemp = getNum('evapTemp');
  updateWirzTally({
    condSatTemp: getNum('condensingTemp'),
    ambientTemp: getNum('ambientTemp'),
    liquidLineTemp: getNum('liquidLineTemp'),
    evapSatTemp: evapTemp,
    evapOutletTemp: getNum('suctionLineTemp'),
    evapTD: (boxTemp !== null && evapTemp !== null) ? (boxTemp - evapTemp) : null,
    sightGlass: mapSightGlassForWirz(selectedSightGlass)
  });
}

function recalculateAll() {
  const boxTemp = getNum('boxTemp'), evapTemp = getNum('evapTemp'), suctionLineTemp = getNum('suctionLineTemp');
  const ambientTemp = getNum('ambientTemp'), condTemp = getNum('condensingTemp'), liquidLineTemp = getNum('liquidLineTemp');
  const drierIn = getNum('drierInlet'), drierOut = getNum('drierOutlet');

  document.getElementById('evapTdDisplay').textContent = fmtTemp((boxTemp !== null && evapTemp !== null) ? (boxTemp - evapTemp) : null);

  const superheat = (suctionLineTemp !== null && evapTemp !== null) ? (suctionLineTemp - evapTemp) : null;
  const shDisplay = document.getElementById('superheatDisplay'), shCard = document.getElementById('superheatCard'), shStatus = document.getElementById('superheatStatus');
  shDisplay.textContent = fmtTemp(superheat);
  if (superheat !== null) {
    shStatus.classList.remove('hidden');
    if (superheat >= 8 && superheat <= 20) {
      shCard.style.borderColor = 'rgba(52, 211, 153, 0.55)';
      shDisplay.className = 'text-2xl font-mono font-bold text-emerald-400';
      shStatus.textContent = 'Normal';
      shStatus.className = 'text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
    } else {
      shCard.style.borderColor = 'rgba(251, 191, 36, 0.55)';
      shDisplay.className = 'text-2xl font-mono font-bold text-amber-400';
      shStatus.textContent = superheat < 8 ? 'Low' : 'High';
      shStatus.className = 'text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40';
    }
  } else {
    shCard.style.borderColor = '#273245'; shDisplay.className = 'text-2xl font-mono font-bold text-slate-200'; shStatus.classList.add('hidden');
  }

  document.getElementById('condSplitDisplay').textContent = fmtTemp((condTemp !== null && ambientTemp !== null) ? (condTemp - ambientTemp) : null);
  document.getElementById('subcoolingDisplay').textContent = fmtTemp((condTemp !== null && liquidLineTemp !== null) ? (condTemp - liquidLineTemp) : null);

  const drierDelta = (drierIn !== null && drierOut !== null) ? (drierIn - drierOut) : null;
  const drierDisplay = document.getElementById('drierDeltaDisplay'), drierCard = document.getElementById('drierCard'), drierWarning = document.getElementById('drierWarning');
  drierDisplay.textContent = fmtTemp(drierDelta);
  if (drierDelta !== null && drierDelta > 2) {
    drierCard.style.borderColor = 'rgba(251, 191, 36, 0.6)'; drierDisplay.className = 'text-xl font-mono font-bold text-amber-400'; drierWarning.classList.remove('hidden');
  } else {
    drierCard.style.borderColor = '#273245'; drierDisplay.className = 'text-xl font-mono font-bold text-slate-200'; drierWarning.classList.add('hidden');
  }
  triggerDiagnosis();
}

function gatherFormData() {
  const boxTemp = getNum('boxTemp'), evapTemp = getNum('evapTemp'), suctionLineTemp = getNum('suctionLineTemp');
  const ambientTemp = getNum('ambientTemp'), condTemp = getNum('condensingTemp'), liquidLineTemp = getNum('liquidLineTemp');
  const drierIn = getNum('drierInlet'), drierOut = getNum('drierOutlet');
  const { meteringDevice, targetTD } = getMeteringConfig();
  return {
    id: 'log_' + Date.now(),
    unitId: document.getElementById('unitId').value.trim() || 'Unnamed Unit',
    meteringDevice, targetTD, diagnosisSummary: lastDiagnosisSummary,
    refrigerant: document.getElementById('refrigerantSelect').value,
    boxRange: selectedBoxRange, boxTemp, suctionPressure: getNum('suctionPressure'), evapTemp, evapManualOverride,
    evapTd: (boxTemp !== null && evapTemp !== null) ? +(boxTemp - evapTemp).toFixed(1) : null,
    suctionLineTemp, superheat: (suctionLineTemp !== null && evapTemp !== null) ? +(suctionLineTemp - evapTemp).toFixed(1) : null,
    ambientTemp, dischargePressure: getNum('dischargePressure'), condTemp, condManualOverride,
    condSplit: (condTemp !== null && ambientTemp !== null) ? +(condTemp - ambientTemp).toFixed(1) : null,
    liquidLineTemp, subcooling: (condTemp !== null && liquidLineTemp !== null) ? +(condTemp - liquidLineTemp).toFixed(1) : null,
    sightGlass: selectedSightGlass, drierInlet: drierIn, drierOutlet: drierOut,
    drierDelta: (drierIn !== null && drierOut !== null) ? +(drierIn - drierOut).toFixed(1) : null,
    volts: getNum('volts'), amps: getNum('amps')
  };
}

function saveCurrentLog() { const entry = gatherFormData(); savedLogs.unshift(entry); persistLogs(); showToast(`Saved log for ${entry.unitId}`); }
function requestResetForm() { openConfirmModal('Clear Form?', 'This will clear all entered readings in the current form. Saved logs will not be affected.', () => { resetForm(); showToast('Form cleared'); }); }

function resetForm() {
  ['unitId', 'boxTemp', 'suctionPressure', 'evapTemp', 'suctionLineTemp', 'ambientTemp', 'dischargePressure', 'condensingTemp', 'liquidLineTemp', 'drierInlet', 'drierOutlet', 'volts', 'amps']
    .forEach((id) => { document.getElementById(id).value = ''; });
  document.getElementById('refrigerantSelect').value = 'R-404A';
  document.getElementById('headerRefBadge').textContent = 'R-404A';
  document.getElementById('metering-device').value = 'TXV|20';
  document.getElementById('target-td').value = '20';
  setOverrideState('evap', false); setOverrideState('cond', false);
  selectedBoxRange = ''; selectedSightGlass = '';
  document.getElementById('boxRangeTagDisplay').textContent = 'No range tagged';
  document.querySelectorAll('.range-btn').forEach((btn) => { btn.className = 'range-btn py-2.5 px-2 rounded-xl border border-steel-700 bg-steel-900/70 text-center transition-all active:scale-95'; });
  document.querySelectorAll('.sight-btn').forEach((btn) => { btn.className = 'sight-btn py-2.5 px-2 rounded-xl border border-steel-700 bg-steel-900/70 text-xs font-semibold text-slate-300 transition-all'; });
  recalculateAll();
}

function loadLogIntoForm(logId) {
  const log = savedLogs.find((l) => l.id === logId);
  if (!log) return;
  document.getElementById('unitId').value = log.unitId === 'Unnamed Unit' ? '' : log.unitId;
  document.getElementById('refrigerantSelect').value = log.refrigerant || 'R-404A';
  document.getElementById('headerRefBadge').textContent = log.refrigerant || 'R-404A';
  if (log.targetTD) document.getElementById('target-td').value = log.targetTD;
  if (log.meteringDevice) {
    const opt = Array.from(document.getElementById('metering-device').options).find((o) => o.value.startsWith(log.meteringDevice + '|'));
    if (opt) document.getElementById('metering-device').value = opt.value;
  }
  setOverrideState('evap', !!log.evapManualOverride); setOverrideState('cond', !!log.condManualOverride);
  document.getElementById('boxTemp').value = log.boxTemp ?? '';
  document.getElementById('suctionPressure').value = log.suctionPressure ?? '';
  document.getElementById('evapTemp').value = log.evapTemp ?? '';
  document.getElementById('suctionLineTemp').value = log.suctionLineTemp ?? '';
  document.getElementById('ambientTemp').value = log.ambientTemp ?? '';
  document.getElementById('dischargePressure').value = log.dischargePressure ?? '';
  document.getElementById('condensingTemp').value = log.condTemp ?? '';
  document.getElementById('liquidLineTemp').value = log.liquidLineTemp ?? '';
  document.getElementById('drierInlet').value = log.drierInlet ?? '';
  document.getElementById('drierOutlet').value = log.drierOutlet ?? '';
  document.getElementById('volts').value = log.volts ?? '';
  document.getElementById('amps').value = log.amps ?? '';
  selectedBoxRange = ''; selectBoxRange(log.boxRange || '');
  selectedSightGlass = ''; selectSightGlass(log.sightGlass || '');
  recalculateAll(); switchTab('new'); showToast(`Loaded ${log.unitId}`);
}

function requestDeleteLog(logId) {
  openConfirmModal('Delete Log?', 'This saved service entry will be permanently removed from this device.', () => {
    savedLogs = savedLogs.filter((l) => l.id !== logId); persistLogs(); renderSavedLogs(); showToast('Log deleted');
  });
}

function renderSavedLogs() {
  const container = document.getElementById('savedLogsList');
  if (savedLogs.length === 0) {
    container.innerHTML = `<div class="card-panel rounded-2xl p-8 text-center"><p class="text-sm font-semibold text-slate-300">No saved logs yet</p><p class="text-xs text-slate-500 mt-1">Fill out the New Log tab and tap Save Log to store readings offline.</p></div>`;
    return;
  }
  container.innerHTML = savedLogs.map((log) => {
    const shBadgeClass = log.superheat !== null ? (log.superheat >= 8 && log.superheat <= 20 ? 'text-emerald-400' : 'text-amber-400') : 'text-slate-400';
    return `
      <details class="card-panel rounded-2xl overflow-hidden group">
        <summary class="list-none cursor-pointer p-4 flex items-center justify-between gap-2 select-none hover:bg-steel-800/40 transition-colors">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="text-sm font-bold text-white truncate">${escapeHtml(log.unitId)}</span>
              <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">${escapeHtml(log.refrigerant)}</span>
              ${log.boxRange ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-steel-800 text-slate-300 border border-steel-700">${escapeHtml(log.boxRange)}</span>` : ''}
            </div>
            <div class="text-[11px] font-mono text-slate-400 mt-1">${escapeHtml(log.meteringDevice || 'TXV')} • ${log.targetTD ?? 20}°F TD</div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-xs font-mono font-bold ${shBadgeClass}">SH: ${log.superheat ?? '--'}°</div>
            <div class="text-[11px] font-mono text-slate-400">SC: ${log.subcooling ?? '--'}°</div>
          </div>
        </summary>
        <div class="border-t border-steel-800 px-4 py-3.5 bg-steel-950/60 space-y-3">
          ${log.diagnosisSummary ? `<div class="text-xs font-mono text-sky-300 bg-steel-900 rounded-lg px-3 py-2 border border-steel-800">${escapeHtml(log.diagnosisSummary)}</div>` : ''}
          <div class="grid grid-cols-3 gap-2 text-center font-mono text-xs">
            <div class="bg-steel-900 rounded-lg p-2 border border-steel-800"><div class="text-[10px] text-slate-500">BOX TEMP</div><div class="font-bold text-slate-200 mt-0.5">${log.boxTemp ?? '--'}°F</div></div>
            <div class="bg-steel-900 rounded-lg p-2 border border-steel-800"><div class="text-[10px] text-slate-500">EVAP T.D</div><div class="font-bold text-slate-200 mt-0.5">${log.evapTd ?? '--'}°F</div></div>
            <div class="bg-steel-900 rounded-lg p-2 border border-steel-800"><div class="text-[10px] text-slate-500">COND SPLIT</div><div class="font-bold text-slate-200 mt-0.5">${log.condSplit ?? '--'}°F</div></div>
            <div class="bg-steel-900 rounded-lg p-2 border border-steel-800"><div class="text-[10px] text-slate-500">SUCT / DISCH</div><div class="font-bold text-slate-200 mt-0.5">${log.suctionPressure ?? '--'}/${log.dischargePressure ?? '--'}</div></div>
            <div class="bg-steel-900 rounded-lg p-2 border border-steel-800"><div class="text-[10px] text-slate-500">DRIER ΔT</div><div class="font-bold ${log.drierDelta > 2 ? 'text-amber-400' : 'text-slate-200'} mt-0.5">${log.drierDelta ?? '--'}°F</div></div>
            <div class="bg-steel-900 rounded-lg p-2 border border-steel-800"><div class="text-[10px] text-slate-500">VOLTS / AMPS</div><div class="font-bold text-slate-200 mt-0.5">${log.volts ?? '--'}V / ${log.amps ?? '--'}A</div></div>
          </div>
          ${log.sightGlass ? `<div class="text-xs text-slate-300"><span class="text-slate-500 font-medium">Sight Glass:</span> ${escapeHtml(log.sightGlass)}</div>` : ''}
          <div class="grid grid-cols-3 gap-2 pt-1">
            <button type="button" onclick="copyLogSummary('${log.id}')" class="py-2 rounded-lg text-xs font-semibold bg-steel-800 hover:bg-steel-700 border border-steel-700 text-sky-300">Copy Summary</button>
            <button type="button" onclick="loadLogIntoForm('${log.id}')" class="py-2 rounded-lg text-xs font-semibold bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300">Load Form</button>
            <button type="button" onclick="requestDeleteLog('${log.id}')" class="py-2 rounded-lg text-xs font-semibold bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300">Delete</button>
          </div>
        </div>
      </details>`;
  }).join('');
}

function copyLogSummary(logId) {
  const log = savedLogs.find((l) => l.id === logId);
  if (!log) return;
  const summary = [
    `HVAC/R SERVICE LOG — ${log.unitId}`,
    `Refrigerant: ${log.refrigerant}${log.boxRange ? ` (${log.boxRange})` : ''} | Device: ${log.meteringDevice || 'TXV'}`,
    log.diagnosisSummary ? `Diagnosis: ${log.diagnosisSummary}` : '',
    `Box Temp: ${log.boxTemp ?? '--'}°F | EVAP T.D: ${log.evapTd ?? '--'}°F`,
    `Suction: ${log.suctionPressure ?? '--'} PSIG | Evap: ${log.evapTemp ?? '--'}°F | Line: ${log.suctionLineTemp ?? '--'}°F | SH: ${log.superheat ?? '--'}°F`,
    `Ambient: ${log.ambientTemp ?? '--'}°F | Disch: ${log.dischargePressure ?? '--'} PSIG | Cond: ${log.condTemp ?? '--'}°F | Split: ${log.condSplit ?? '--'}°F`,
    `Liquid Line: ${log.liquidLineTemp ?? '--'}°F | SC: ${log.subcooling ?? '--'}°F`,
    `Sight Glass: ${log.sightGlass || '--'} | Drier ΔT: ${log.drierDelta ?? '--'}°F (${log.drierInlet ?? '--'}°/${log.drierOutlet ?? '--'}°)`,
    `Electrical: ${log.volts ?? '--'}V / ${log.amps ?? '--'}A`
  ].filter(Boolean).join('\n');
  const ta = document.createElement('textarea');
  ta.value = summary; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.focus(); ta.select();
  try { document.execCommand('copy'); showToast('Summary copied to clipboard'); } catch (e) { showToast('Could not copy summary'); }
  document.body.removeChild(ta);
}

function exportLogsToCSV() {
  if (savedLogs.length === 0) { showToast('No saved logs to export'); return; }
  const headers = [
    'Unit ID', 'Metering Device', 'Target TD (F)', 'Diagnosis', 'Refrigerant', 'Box Range', 'Box Temp (F)',
    'Suction Pressure (PSIG)', 'Evap Temp (F)', 'EVAP T.D (F)', 'Suction Line Temp (F)', 'SUPERHEAT (F)',
    'Ambient Temp (F)', 'Discharge Pressure (PSIG)', 'Condensing Temp (F)', 'Condenser Split (F)',
    'Liquid Line Temp (F)', 'SUBCOOLING (F)', 'Sight Glass', 'Filter Drier Inlet (F)', 'Filter Drier Outlet (F)', 'Filter Drier dT (F)',
    'VOLTS', 'AMPS'
  ];
  const csvEscape = (v) => {
    if (v === null || v === undefined) return '';
    const str = String(v);
    return (str.includes(',') || str.includes('"') || str.includes('\n')) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const rows = savedLogs.map((l) => [
    l.unitId, l.meteringDevice, l.targetTD, l.diagnosisSummary, l.refrigerant, l.boxRange, l.boxTemp,
    l.suctionPressure, l.evapTemp, l.evapTd, l.suctionLineTemp, l.superheat, l.ambientTemp, l.dischargePressure, l.condTemp, l.condSplit,
    l.liquidLineTemp, l.subcooling, l.sightGlass, l.drierInlet, l.drierOutlet, l.drierDelta, l.volts, l.amps
  ].map(csvEscape).join(','));
  const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = `hvac_service_logs_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link); link.click(); document.body.removeChild(link); URL.revokeObjectURL(url);
  showToast('CSV exported');
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  document.getElementById('toastText').textContent = msg;
  toast.classList.remove('hidden', 'toast-active'); void toast.offsetWidth; toast.classList.add('toast-active');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.classList.add('hidden'); }, 2400);
}

function openConfirmModal(title, message, onConfirm) {
  document.getElementById('confirmModalTitle').textContent = title;
  document.getElementById('confirmModalMessage').textContent = message;
  confirmCallback = onConfirm;
  document.getElementById('confirmModalActionBtn').onclick = () => { const fn = confirmCallback; closeConfirmModal(); if (fn) fn(); };
  document.getElementById('confirmModal').classList.remove('hidden');
}

function closeConfirmModal() { document.getElementById('confirmModal').classList.add('hidden'); confirmCallback = null; }
function escapeHtml(str) { return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
