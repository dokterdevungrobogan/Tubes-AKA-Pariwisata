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

  // DOM References
  const el = {
    navItems: document.querySelectorAll('.nav-item'),
    views: document.querySelectorAll('.view-section'),
    pageTitle: document.getElementById('pageTitle'),
    pageDesc: document.getElementById('pageDesc'),
    statusPill: document.getElementById('statusPill'),
    statusText: document.getElementById('statusText'),
    sidebarTotalDest: document.getElementById('sidebarTotalDest'),

    modeInputs: document.querySelectorAll('input[name="algoMode"]'),
    inputN: document.getElementById('inputN'),
    presetBtns: document.querySelectorAll('.preset-btn'),
    runBtn: document.getElementById('runBenchmarkBtn'),
    safetyWarning: document.getElementById('safetyWarning'),

    resCombinations: document.getElementById('resCombinations'),
    resSubN: document.getElementById('resSubN'),
    resCost: document.getElementById('resCost'),
    resDuration: document.getElementById('resDuration'),
    resIterTime: document.getElementById('resIterTime'),
    resIterMeta: document.getElementById('resIterMeta'),
    resRecTime: document.getElementById('resRecTime'),
    resRecMeta: document.getElementById('resRecMeta'),
    matchBadge: document.getElementById('matchBadge'),
    matchText: document.getElementById('matchText'),

    destCountLabel: document.getElementById('destCountLabel'),
    processedDestBody: document.getElementById('processedDestBody'),
    historyTableBody: document.getElementById('historyTableBody'),
    resetHistoryBtn: document.getElementById('resetHistoryBtn'),
    toggleScaleBtn: document.getElementById('toggleScaleBtn'),
    chartCanvas: document.getElementById('runtimeChart'),
    chartEmpty: document.getElementById('chartEmpty'),

    datasetSearch: document.getElementById('datasetSearch'),
    cityFilter: document.getElementById('cityFilter'),
    fullDatasetBody: document.getElementById('fullDatasetBody')
  };

  const VIEW_META = {
    dashboard: {
      title: 'Dashboard Pengujian Kompleksitas',
      desc: 'Studi kasus perhitungan jumlah kombinasi skema itinerary kunjungan dari n destinasi wisata pertama.'
    },
    dataset: {
      title: 'Eksplorasi Dataset Destinasi Wisata',
      desc: 'Data bersumber langsung dari tourism_with_id.csv (437 destinasi wisata di 5 kota).'
    },
    theory: {
      title: 'Model Matematis & Analisis Kompleksitas',
      desc: 'Relasi rekurens F(n) = F(n - 1) + F(n - 2) dengan pendekatan Iteratif O(n) vs Rekursif Naif O(2ⁿ).'
    }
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
    if (hrs === 0) return `${formatNumber(mins)} menit`;
    return `${formatNumber(minutes)} menit (${hrs}j ${mins}m)`;
  }

  function formatMs(ms) {
    if (ms == null) return '—';
    if (ms < 0.001) return `${ms.toFixed(6)} ms`;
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

  // Navigation
  function initNavigation() {
    el.navItems.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.view;
        el.navItems.forEach((b) => b.classList.toggle('active', b === btn));
        el.views.forEach((v) => v.classList.toggle('active', v.id === `view-${target}`));
        if (VIEW_META[target]) {
          el.pageTitle.textContent = VIEW_META[target].title;
          el.pageDesc.textContent = VIEW_META[target].desc;
        }
      });
    });
  }

  // Safety warning & Preset synchronization
  function updateSafetyWarning() {
    const n = parseInt(el.inputN.value, 10);
    const mode = getSelectedMode();
    const usesRecursive = mode === 'recursive' || mode === 'compare';

    el.presetBtns.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.n) === n);
    });

    if (Number.isNaN(n) || n < MIN_N || n > MAX_N) {
      el.safetyWarning.className = 'alert-box danger';
      el.safetyWarning.textContent = `Nilai n harus berada pada rentang ${MIN_N} sampai ${MAX_N}.`;
      return;
    }

    if (usesRecursive && n >= 38) {
      el.safetyWarning.className = 'alert-box danger';
      el.safetyWarning.textContent =
        `Peringatan Batas Aman (n = ${n}): Mode Rekursif Naif O(2ⁿ) memicu ratusan juta pemanggilan tanpa memoization dan dapat menjeda tab selama 1–5 detik.`;
    } else if (usesRecursive && n >= 34) {
      el.safetyWarning.className = 'alert-box warn';
      el.safetyWarning.textContent =
        `Perhatian (n = ${n}): Mode Rekursif Naif O(2ⁿ) mulai memakan waktu signifikan (puluhan juta pemanggilan fungsi). Untuk n > 40 tidak diizinkan agar browser tidak freeze.`;
    } else {
      el.safetyWarning.className = 'alert-box hidden';
      el.safetyWarning.textContent = '';
    }
  }

  function setStatus(running, text) {
    el.statusPill.classList.toggle('running', running);
    el.statusText.textContent = text;
    el.runBtn.disabled = running;
    el.runBtn.textContent = running ? 'Mengukur Waktu...' : 'Jalankan Pengujian';
  }

  // Render Processed Destinations (1..n)
  function renderProcessedDestinations(n) {
    const slice = destinations.slice(0, n);
    el.destCountLabel.textContent = slice.length;

    if (slice.length === 0) {
      el.processedDestBody.innerHTML =
        '<tr><td colspan="5" class="empty-cell">Tidak ada destinasi.</td></tr>';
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

  // Render Comparison History Table
  function renderHistoryTable() {
    if (state.history.length === 0) {
      el.historyTableBody.innerHTML =
        '<tr><td colspan="6" class="empty-cell">Riwayat pengujian masih kosong.</td></tr>';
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
            <td><strong>n = ${entry.n}</strong></td>
            <td><code>${formatNumber(entry.combinations)}</code></td>
            <td class="num text-iter">${iterCell}</td>
            <td class="num text-rec">${recCell}</td>
            <td class="num">${diffCell}</td>
          </tr>`;
      })
      .join('');
  }

  // Chart.js Initialization & Update
  function initChart() {
    if (typeof window.Chart !== 'function') {
      el.chartEmpty.textContent = 'Chart.js gagal dimuat (periksa koneksi internet untuk CDN).';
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
            borderColor: '#10b981',
            backgroundColor: 'rgba(16, 185, 129, 0.15)',
            borderWidth: 2.5,
            pointRadius: 4,
            pointHoverRadius: 6,
            tension: 0.2,
            spanGaps: true
          },
          {
            label: 'Rekursif Naif O(2ⁿ)',
            data: [],
            borderColor: '#f43f5e',
            backgroundColor: 'rgba(244, 63, 94, 0.15)',
            borderWidth: 2.5,
            pointRadius: 4,
            pointHoverRadius: 6,
            tension: 0.2,
            spanGaps: true
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false
        },
        plugins: {
          legend: {
            labels: {
              color: '#f8fafc',
              usePointStyle: true,
              boxWidth: 8
            }
          },
          tooltip: {
            backgroundColor: '#0f172a',
            borderColor: '#334155',
            borderWidth: 1,
            titleColor: '#f8fafc',
            bodyColor: '#f8fafc',
            callbacks: {
              title: (items) => `Ukuran Input n = ${items[0].label}`,
              label: (ctxItem) => {
                const v = ctxItem.parsed.y;
                if (v == null) return `${ctxItem.dataset.label}: —`;
                return `${ctxItem.dataset.label}: ${formatMs(v)}`;
              }
            }
          }
        },
        scales: {
          x: {
            title: {
              display: true,
              text: 'Ukuran Input (n Destinasi)',
              color: '#94a3b8'
            },
            ticks: { color: '#94a3b8' },
            grid: { color: 'rgba(51, 65, 85, 0.4)' }
          },
          y: {
            type: 'linear',
            beginAtZero: true,
            title: {
              display: true,
              text: 'Running Time (ms)',
              color: '#94a3b8'
            },
            ticks: { color: '#94a3b8' },
            grid: { color: 'rgba(51, 65, 85, 0.4)' }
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

    // Aggregate latest measurement per distinct n, sorted ascending by n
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

  // Run Benchmark
  function runBenchmark() {
    if (state.isRunning) return;
    if (!hitungItineraryIteratif || !hitungItineraryRekursif) {
      el.matchBadge.className = 'match-badge mismatch';
      el.matchBadge.textContent = 'ERROR';
      el.matchText.textContent = 'Modul algoritma tidak ditemukan.';
      return;
    }

    const n = getValidatedN();
    const mode = getSelectedMode();
    updateSafetyWarning();

    state.isRunning = true;
    setStatus(true, `Menjalankan uji n = ${n}...`);

    // Yield briefly so the browser paints the running state before heavy synchronous recursion
    setTimeout(() => {
      try {
        let iterBench = null;
        let recBench = null;

        if (mode === 'iterative' || mode === 'compare') {
          iterBench = benchmarkAlgorithm(hitungItineraryIteratif, destinations, n, false);
        }
        if (mode === 'recursive' || mode === 'compare') {
          recBench = benchmarkAlgorithm(hitungItineraryRekursif, destinations, n, true);
        }

        const primaryRes = (iterBench || recBench).result;

        // Update Summary Cards
        el.resCombinations.textContent = formatNumber(primaryRes.combinations);
        el.resSubN.textContent = `Untuk n = ${n} destinasi pertama`;
        el.resCost.textContent = formatRupiah(primaryRes.totalCost);
        el.resDuration.textContent = `Durasi total: ${formatDuration(primaryRes.totalDuration)}`;

        if (iterBench) {
          el.resIterTime.textContent = formatMs(iterBench.avgTimeMs);
          el.resIterMeta.textContent = `Rata-rata ${formatNumber(iterBench.iterations)}× ulang`;
        } else {
          el.resIterTime.textContent = '—';
          el.resIterMeta.textContent = 'Tidak dijalankan';
        }

        if (recBench) {
          el.resRecTime.textContent = formatMs(recBench.avgTimeMs);
          el.resRecMeta.textContent = `Rata-rata ${formatNumber(recBench.iterations)}× ulang`;
        } else {
          el.resRecTime.textContent = '—';
          el.resRecMeta.textContent = 'Tidak dijalankan';
        }

        // Consistency Status
        if (iterBench && recBench) {
          const isMatch =
            iterBench.result.combinations === recBench.result.combinations &&
            iterBench.result.totalCost === recBench.result.totalCost &&
            iterBench.result.totalDuration === recBench.result.totalDuration;

          if (isMatch) {
            el.matchBadge.className = 'match-badge ok';
            el.matchBadge.textContent = 'HASIL COCOK';
            el.matchText.textContent = `Iteratif O(n) dan Rekursif O(2ⁿ) menghasilkan nilai identik (${formatNumber(primaryRes.combinations)} kombinasi).`;
          } else {
            el.matchBadge.className = 'match-badge mismatch';
            el.matchBadge.textContent = 'TIDAK COCOK';
            el.matchText.textContent = 'Terdapat perbedaan hasil antara Iteratif dan Rekursif.';
          }
        } else {
          el.matchBadge.className = 'match-badge single';
          el.matchBadge.textContent = mode === 'iterative' ? 'MODE ITERATIF' : 'MODE REKURSIF';
          el.matchText.textContent = `Eksekusi tunggal selesai untuk n = ${n} destinasi (${formatNumber(primaryRes.combinations)} kombinasi).`;
        }

        // Record History
        state.history.push({
          n,
          combinations: primaryRes.combinations,
          iterMs: iterBench ? iterBench.avgTimeMs : null,
          recMs: recBench ? recBench.avgTimeMs : null
        });

        renderProcessedDestinations(n);
        renderHistoryTable();
        updateChart();
        setStatus(false, `Selesai (n = ${n})`);
      } finally {
        state.isRunning = false;
      }
    }, 25);
  }

  // Dataset Explorer
  function initDatasetExplorer() {
    el.sidebarTotalDest.textContent = `${destinations.length} lokasi`;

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

      if (filtered.length === 0) {
        el.fullDatasetBody.innerHTML =
          '<tr><td colspan="7" class="empty-cell">Tidak ada destinasi yang sesuai filter.</td></tr>';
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

    el.inputN.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runBenchmark();
    });

    el.resetHistoryBtn.addEventListener('click', () => {
      state.history = [];
      renderHistoryTable();
      updateChart();
      setStatus(false, 'Riwayat direset');
    });

    el.toggleScaleBtn.addEventListener('click', () => {
      state.useLogScale = !state.useLogScale;
      el.toggleScaleBtn.textContent = state.useLogScale ? 'Skala: Logaritmik' : 'Skala: Linear';
      updateChart();
    });
  }

  // Boot
  initNavigation();
  initChart();
  initDatasetExplorer();
  initEvents();
  updateSafetyWarning();
})();
