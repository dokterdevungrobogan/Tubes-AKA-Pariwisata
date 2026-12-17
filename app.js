(() => {
  const destinations = window.TOURISM_DATA || [];
  const {
    hitungItineraryRekursif,
    hitungItineraryIteratif,
    benchmarkAlgorithm
  } = window.ItineraryAlgorithms || {};

  const MIN_N = 1;
  const MAX_N = 40;

  const state = {
    history: [],
    useLogScale: false,
    chart: null,
    isRunning: false
  };

  const el = {
    sidebar: document.querySelector('.sidebar'),
    menuToggle: document.getElementById('menuToggle'),
    navItems: document.querySelectorAll('.nav-item'),
    views: document.querySelectorAll('.view-section'),
    pageTitle: document.getElementById('pageTitle'),
    statusPill: document.getElementById('statusPill'),
    statusText: document.getElementById('statusText'),
    sidebarTotalDest: document.getElementById('sidebarTotalDest'),
    matchBadge: document.getElementById('matchBadge'),

    modeInputs: document.querySelectorAll('input[name="algoMode"]'),
    inputN: document.getElementById('inputN'),
    presetBtns: document.querySelectorAll('.preset-btn'),
    runBtn: document.getElementById('runBenchmarkBtn'),
    autoSweepBtn: document.getElementById('autoSweepBtn'),
    safetyWarning: document.getElementById('safetyWarning'),

    resCombinations: document.getElementById('resCombinations'),
    resSubN: document.getElementById('resSubN'),
    resCost: document.getElementById('resCost'),
    resDuration: document.getElementById('resDuration'),
    resIterTime: document.getElementById('resIterTime'),
    resIterMeta: document.getElementById('resIterMeta'),
    resRecTime: document.getElementById('resRecTime'),
    resRecMeta: document.getElementById('resRecMeta'),

    destCountLabel: document.getElementById('destCountLabel'),
    processedDestBody: document.getElementById('processedDestBody'),
    historyTableBody: document.getElementById('historyTableBody'),
    resetHistoryBtn: document.getElementById('resetHistoryBtn'),
    scaleBtns: document.querySelectorAll('.scale-btn'),
    chartCanvas: document.getElementById('runtimeChart'),
    chartEmpty: document.getElementById('chartEmpty'),

    datasetSearch: document.getElementById('datasetSearch'),
    cityFilter: document.getElementById('cityFilter'),
    datasetCountInfo: document.getElementById('datasetCountInfo'),
    fullDatasetBody: document.getElementById('fullDatasetBody')
  };

  const VIEW_TITLES = {
    dashboard: 'Pengujian Kompleksitas',
    dataset: 'Dataset Destinasi',
    theory: 'Model & Kompleksitas'
  };

  // Formatters
  function formatNumber(num) {
    return new Intl.NumberFormat('id-ID').format(num);
  }

  function formatRupiah(amount) {
    return 'Rp ' + new Intl.NumberFormat('id-ID').format(amount);
  }

  function formatDuration(minutes) {
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hrs === 0) return `${formatNumber(mins)} mnt`;
    return `${formatNumber(minutes)} mnt (${hrs}j ${mins}m)`;
  }

  function formatMs(ms) {
    if (ms == null) return '—';
    if (ms < 0.001) return `${(ms * 1000).toFixed(2)} µs`;
    if (ms < 1) return `${ms.toFixed(4)} ms`;
    return `${ms.toFixed(2)} ms`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getSelectedMode() {
    const checked = document.querySelector('input[name="algoMode"]:checked');
    return checked ? checked.value : 'compare';
  }

  function getValidatedN() {
    let val = parseInt(el.inputN.value, 10);
    if (Number.isNaN(val)) val = 1;
    val = Math.max(MIN_N, Math.min(MAX_N, val));
    el.inputN.value = val;
    return val;
  }

  // Navigation & Mobile Menu
  function initNavigation() {
    if (el.menuToggle) {
      el.menuToggle.addEventListener('click', () => {
        const isOpen = el.sidebar.classList.toggle('open');
        el.menuToggle.setAttribute('aria-expanded', String(isOpen));
      });
    }

    el.navItems.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.view;
        el.navItems.forEach((b) => b.classList.toggle('active', b === btn));
        el.views.forEach((v) => v.classList.toggle('active', v.id === `view-${target}`));
        if (VIEW_TITLES[target]) {
          el.pageTitle.textContent = VIEW_TITLES[target];
        }
        el.sidebar.classList.remove('open');
        if (el.menuToggle) el.menuToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Safety Warning
  function updateSafetyWarning() {
    const n = parseInt(el.inputN.value, 10);
    const mode = getSelectedMode();
    const usesRecursive = mode === 'recursive' || mode === 'compare';

    el.presetBtns.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.n) === n);
    });

    if (Number.isNaN(n) || n < MIN_N || n > MAX_N) {
      el.safetyWarning.className = 'alert-box danger';
      el.safetyWarning.textContent = `Input n harus antara ${MIN_N} sampai ${MAX_N}.`;
      return;
    }

    if (usesRecursive && n >= 38) {
      el.safetyWarning.className = 'alert-box danger';
      el.safetyWarning.textContent = `Batas aman (n = ${n}): Rekursif O(2ⁿ) memakan waktu ±1–5 detik.`;
    } else if (usesRecursive && n >= 34) {
      el.safetyWarning.className = 'alert-box warn';
      el.safetyWarning.textContent = `Perhatian (n = ${n}): Rekursif O(2ⁿ) mulai berat. Batas maksimal n = 40.`;
    } else {
      el.safetyWarning.className = 'alert-box hidden';
      el.safetyWarning.textContent = '';
    }
  }

  function setStatus(running, text) {
    el.statusPill.classList.toggle('running', running);
    el.statusText.textContent = text;
    el.runBtn.disabled = running;
    el.autoSweepBtn.disabled = running;
    el.runBtn.textContent = running ? 'Proses...' : 'Jalankan';
  }

  // Processed Destinations Table (1..n)
  function renderProcessedDestinations(n) {
    const slice = destinations.slice(0, n);
    el.destCountLabel.textContent = slice.length;

    if (slice.length === 0) {
      el.processedDestBody.innerHTML =
        '<tr><td colspan="5" class="empty-cell">Belum ada data.</td></tr>';
      return;
    }

    el.processedDestBody.innerHTML = slice
      .map(
        (d, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td>${escapeHtml(d.name)}</td>
          <td>${escapeHtml(d.category)}</td>
          <td class="num">${d.price > 0 ? formatRupiah(d.price) : 'Gratis'}</td>
          <td class="num">${d.time_minutes != null ? `${d.time_minutes} mnt` : '—'}</td>
        </tr>`
      )
      .join('');
  }

  // History Table
  function renderHistoryTable() {
    if (state.history.length === 0) {
      el.historyTableBody.innerHTML =
        '<tr><td colspan="6" class="empty-cell">Belum ada riwayat.</td></tr>';
      return;
    }

    el.historyTableBody.innerHTML = state.history
      .map((entry, idx) => {
        const iterCell = entry.iterMs != null ? formatMs(entry.iterMs) : '—';
        const recCell = entry.recMs != null ? formatMs(entry.recMs) : '—';

        let diffCell = '—';
        if (entry.iterMs != null && entry.recMs != null) {
          const diff = entry.recMs - entry.iterMs;
          const ratio = entry.iterMs > 0 ? entry.recMs / entry.iterMs : 0;
          const sign = diff >= 0 ? '+' : '';
          diffCell = `${sign}${formatMs(diff)} (${formatNumber(Math.round(ratio))}×)`;
        }

        return `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${entry.n}</strong></td>
            <td><code>${formatNumber(entry.combinations)}</code></td>
            <td class="num text-iter">${iterCell}</td>
            <td class="num text-rec">${recCell}</td>
            <td class="num">${diffCell}</td>
          </tr>`;
      })
      .join('');
  }

  // Chart Gradient Helper
  function makeAreaGradient(ctx, chartArea, topColor, bottomColor) {
    if (!chartArea) return topColor;
    const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    gradient.addColorStop(0, topColor);
    gradient.addColorStop(1, bottomColor);
    return gradient;
  }

  // Chart.js Initialization
  function initChart() {
    if (typeof window.Chart !== 'function') {
      el.chartEmpty.textContent = 'Chart.js gagal dimuat (butuh koneksi internet).';
      el.chartEmpty.classList.remove('hidden');
      return;
    }

    const ctx = el.chartCanvas.getContext('2d');
    state.chart = new window.Chart(ctx, {
      type: 'line',
      data: {
        labels: [],
        datasets: [
          {
            label: 'Iteratif O(n)',
            data: [],
            borderColor: '#2d6a4f',
            backgroundColor: (context) => {
              const { ctx: c, chartArea } = context.chart;
              return makeAreaGradient(c, chartArea, 'rgba(45, 106, 79, 0.22)', 'rgba(45, 106, 79, 0.0)');
            },
            fill: true,
            borderWidth: 2.5,
            pointBackgroundColor: '#2d6a4f',
            pointBorderColor: '#fcfbf8',
            pointBorderWidth: 2,
            pointRadius: 5,
            pointHoverRadius: 7,
            cubicInterpolationMode: 'monotone',
            tension: 0.3,
            spanGaps: true
          },
          {
            label: 'Rekursif Naif O(2ⁿ)',
            data: [],
            borderColor: '#b83b2a',
            backgroundColor: (context) => {
              const { ctx: c, chartArea } = context.chart;
              return makeAreaGradient(c, chartArea, 'rgba(184, 59, 42, 0.24)', 'rgba(184, 59, 42, 0.0)');
            },
            fill: true,
            borderWidth: 2.5,
            pointBackgroundColor: '#b83b2a',
            pointBorderColor: '#fcfbf8',
            pointBorderWidth: 2,
            pointRadius: 5,
            pointHoverRadius: 7,
            cubicInterpolationMode: 'monotone',
            tension: 0.3,
            spanGaps: true
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
          duration: 420,
          easing: 'easeOutQuart'
        },
        interaction: {
          mode: 'index',
          intersect: false
        },
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: {
              color: '#1c1917',
              font: {
                family: "'Inter', sans-serif",
                size: 12,
                weight: '600'
              },
              usePointStyle: true,
              pointStyle: 'circle',
              boxWidth: 8,
              padding: 16
            }
          },
          tooltip: {
            backgroundColor: '#1c1917',
            borderColor: '#7a4b2a',
            borderWidth: 1,
            padding: 10,
            cornerRadius: 8,
            titleColor: '#f6f1e9',
            bodyColor: '#fcfbf8',
            titleFont: { family: "'Inter', sans-serif", size: 12, weight: '700' },
            bodyFont: { family: "'JetBrains Mono', monospace", size: 11 },
            footerFont: { family: "'JetBrains Mono', monospace", size: 11 },
            footerColor: '#e6ccb2',
            callbacks: {
              title: (items) => `Input n = ${items[0].label}`,
              label: (ctxItem) => {
                const v = ctxItem.parsed.y;
                if (v == null) return ` ${ctxItem.dataset.label}: —`;
                return ` ${ctxItem.dataset.label}: ${formatMs(v)}`;
              },
              footer: (items) => {
                if (items.length === 2 && items[0].parsed.y > 0 && items[1].parsed.y != null) {
                  const ratio = items[1].parsed.y / items[0].parsed.y;
                  return `Rasio: ${formatNumber(Math.round(ratio))}× lebih lambat`;
                }
                return '';
              }
            }
          }
        },
        scales: {
          x: {
            title: {
              display: true,
              text: 'Ukuran Input (n)',
              color: '#6b6156',
              font: { family: "'Inter', sans-serif", size: 11, weight: '600' }
            },
            ticks: {
              color: '#6b6156',
              font: { family: "'JetBrains Mono', monospace", size: 11 }
            },
            grid: {
              display: false
            },
            border: {
              color: '#dfd4c3'
            }
          },
          y: {
            type: 'linear',
            beginAtZero: true,
            title: {
              display: true,
              text: 'Running Time (ms)',
              color: '#6b6156',
              font: { family: "'Inter', sans-serif", size: 11, weight: '600' }
            },
            ticks: {
              color: '#6b6156',
              font: { family: "'JetBrains Mono', monospace", size: 11 },
              callback: (value) => {
                const num = Number(value);
                if (num === 0) return '0';
                if (num < 0.01) return num.toExponential(0);
                if (num < 1) return num.toFixed(2);
                return formatNumber(Number(num.toFixed(1)));
              }
            },
            grid: {
              color: 'rgba(164, 113, 72, 0.16)',
              tickLength: 0
            },
            border: {
              dash: [4, 4],
              color: 'transparent'
            }
          }
        }
      }
    });
  }

  function updateChart() {
    if (!state.chart) return;

    if (state.history.length === 0) {
      el.chartEmpty.classList.remove('hidden');
      state.chart.data.labels = [];
      state.chart.data.datasets[0].data = [];
      state.chart.data.datasets[1].data = [];
      state.chart.update();
      return;
    }

    el.chartEmpty.classList.add('hidden');

    const byN = new Map();
    for (const item of state.history) {
      const existing = byN.get(item.n) || { n: item.n, iterMs: null, recMs: null };
      if (item.iterMs != null) existing.iterMs = item.iterMs;
      if (item.recMs != null) existing.recMs = item.recMs;
      byN.set(item.n, existing);
    }

    const sorted = Array.from(byN.values()).sort((a, b) => a.n - b.n);
    state.chart.data.labels = sorted.map((p) => p.n);
    state.chart.data.datasets[0].data = sorted.map((p) =>
      state.useLogScale && p.iterMs === 0 ? 0.00001 : p.iterMs
    );
    state.chart.data.datasets[1].data = sorted.map((p) =>
      state.useLogScale && p.recMs === 0 ? 0.00001 : p.recMs
    );

    state.chart.options.scales.y.type = state.useLogScale ? 'logarithmic' : 'linear';
    state.chart.options.scales.y.beginAtZero = !state.useLogScale;
    state.chart.update();
  }

  // Execute Single Benchmark Step
  function executeSingle(n, mode) {
    let iterBench = null;
    let recBench = null;

    if (mode === 'iterative' || mode === 'compare') {
      iterBench = benchmarkAlgorithm(hitungItineraryIteratif, destinations, n, false);
    }
    if (mode === 'recursive' || mode === 'compare') {
      recBench = benchmarkAlgorithm(hitungItineraryRekursif, destinations, n, true);
    }

    const primaryRes = (iterBench || recBench).result;

    el.resCombinations.textContent = formatNumber(primaryRes.combinations);
    el.resSubN.textContent = `n = ${n} destinasi`;
    el.resCost.textContent = formatRupiah(primaryRes.totalCost);
    el.resDuration.textContent = formatDuration(primaryRes.totalDuration);

    if (iterBench) {
      el.resIterTime.textContent = formatMs(iterBench.avgTimeMs);
      el.resIterMeta.textContent = `${formatNumber(iterBench.iterations)}× rata-rata`;
    } else {
      el.resIterTime.textContent = '—';
      el.resIterMeta.textContent = 'Nonaktif';
    }

    if (recBench) {
      el.resRecTime.textContent = formatMs(recBench.avgTimeMs);
      el.resRecMeta.textContent = `${formatNumber(recBench.iterations)}× rata-rata`;
    } else {
      el.resRecTime.textContent = '—';
      el.resRecMeta.textContent = 'Nonaktif';
    }

    if (iterBench && recBench) {
      const isMatch =
        iterBench.result.combinations === recBench.result.combinations &&
        iterBench.result.totalCost === recBench.result.totalCost &&
        iterBench.result.totalDuration === recBench.result.totalDuration;

      el.matchBadge.className = isMatch ? 'match-badge ok' : 'match-badge mismatch';
      el.matchBadge.textContent = isMatch ? 'HASIL COCOK' : 'TIDAK COCOK';
    } else {
      el.matchBadge.className = 'match-badge single';
      el.matchBadge.textContent = mode === 'iterative' ? 'ITERATIF' : 'REKURSIF';
    }

    state.history.push({
      n,
      combinations: primaryRes.combinations,
      iterMs: iterBench ? iterBench.avgTimeMs : null,
      recMs: recBench ? recBench.avgTimeMs : null
    });

    renderProcessedDestinations(n);
    renderHistoryTable();
    updateChart();
  }

  function runBenchmark() {
    if (state.isRunning || !hitungItineraryIteratif || !hitungItineraryRekursif) return;

    const n = getValidatedN();
    const mode = getSelectedMode();
    updateSafetyWarning();

    state.isRunning = true;
    setStatus(true, `Uji n = ${n}...`);

    setTimeout(() => {
      try {
        executeSingle(n, mode);
        setStatus(false, `Selesai (n = ${n})`);
      } finally {
        state.isRunning = false;
      }
    }, 20);
  }

  // Auto-Plot Sweep (n = 5, 10, 15, 20, 25, 30, 35)
  function runAutoSweep() {
    if (state.isRunning || !hitungItineraryIteratif || !hitungItineraryRekursif) return;

    const sweepValues = [5, 10, 15, 20, 25, 30, 35];
    const compareRadio = document.querySelector('input[name="algoMode"][value="compare"]');
    if (compareRadio) compareRadio.checked = true;

    state.isRunning = true;
    let idx = 0;

    function step() {
      if (idx >= sweepValues.length) {
        state.isRunning = false;
        setStatus(false, 'Kurva 5→35 selesai');
        return;
      }
      const currentN = sweepValues[idx++];
      el.inputN.value = currentN;
      updateSafetyWarning();
      setStatus(true, `Plot n = ${currentN}...`);

      setTimeout(() => {
        executeSingle(currentN, 'compare');
        step();
      }, 30);
    }

    step();
  }

  // Dataset Explorer
  function initDatasetExplorer() {
    el.sidebarTotalDest.textContent = `${destinations.length} destinasi`;

    const cities = [...new Set(destinations.map((d) => d.city))].sort();
    cities.forEach((city) => {
      const opt = document.createElement('option');
      opt.value = city;
      opt.textContent = city;
      el.cityFilter.appendChild(opt);
    });

    function renderDatasetTable() {
      const query = el.datasetSearch.value.trim().toLowerCase();
      const city = el.cityFilter.value;

      const filtered = destinations.filter((d) => {
        const matchCity = !city || d.city === city;
        const matchQuery =
          !query ||
          d.name.toLowerCase().includes(query) ||
          d.category.toLowerCase().includes(query);
        return matchCity && matchQuery;
      });

      el.datasetCountInfo.textContent = `${filtered.length} destinasi`;

      if (filtered.length === 0) {
        el.fullDatasetBody.innerHTML =
          '<tr><td colspan="7" class="empty-cell">Data tidak ditemukan.</td></tr>';
        return;
      }

      el.fullDatasetBody.innerHTML = filtered
        .map(
          (d) => `
          <tr>
            <td>${d.id}</td>
            <td>${escapeHtml(d.name)}</td>
            <td>${escapeHtml(d.category)}</td>
            <td>${escapeHtml(d.city)}</td>
            <td class="num">${d.price > 0 ? formatRupiah(d.price) : 'Gratis'}</td>
            <td class="num">${d.rating.toFixed(1)}</td>
            <td class="num">${d.time_minutes != null ? `${d.time_minutes} mnt` : '—'}</td>
          </tr>`
        )
        .join('');
    }

    el.datasetSearch.addEventListener('input', renderDatasetTable);
    el.cityFilter.addEventListener('change', renderDatasetTable);
    renderDatasetTable();
  }

  // Event Bindings
  function initEvents() {
    el.modeInputs.forEach((input) => {
      input.addEventListener('change', updateSafetyWarning);
    });

    el.inputN.addEventListener('input', updateSafetyWarning);

    el.presetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        el.inputN.value = btn.dataset.n;
        updateSafetyWarning();
      });
    });

    el.runBtn.addEventListener('click', runBenchmark);
    el.autoSweepBtn.addEventListener('click', runAutoSweep);

    el.inputN.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runBenchmark();
    });

    el.resetHistoryBtn.addEventListener('click', () => {
      state.history = [];
      renderHistoryTable();
      updateChart();
      el.matchBadge.className = 'match-badge';
      el.matchBadge.textContent = 'SIAP';
      setStatus(false, 'Direset');
    });

    el.scaleBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.useLogScale = btn.dataset.scale === 'log';
        el.scaleBtns.forEach((b) => b.classList.toggle('active', b === btn));
        updateChart();
      });
    });
  }

  // Boot
  initNavigation();
  initChart();
  initDatasetExplorer();
  initEvents();
  updateSafetyWarning();
})();
