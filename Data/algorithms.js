/**
 * Modul Algoritma Analisis Kompleksitas — Studi Kasus Pariwisata
 * Perhitungan Jumlah Kombinasi Skema Itinerary Kunjungan dari n Destinasi Wisata
 *
 * Model Matematis:
 * Dalam menyusun jadwal dari n destinasi pertama, wisatawan dapat mengambil:
 * - 1 destinasi langsung dalam satu sesi kunjungan -> sisa (n - 1) destinasi
 * - Gabungan 2 destinasi berurutan dalam satu sesi -> sisa (n - 2) destinasi
 *
 * Relasi rekurens:
 *   F(n) = F(n - 1) + F(n - 2)
 *   Basis: F(0) = 1, F(1) = 1
 */

/**
 * Implementasi Rekursif Naif TANPA memoization — Kompleksitas Waktu O(2^n).
 * Memanggil fungsi rekursif dua kali (n - 1 dan n - 2) di setiap cabang.
 *
 * @param {Array<Object>} destinations - Daftar objek destinasi wisata.
 * @param {number} n - Jumlah destinasi pertama yang diproses.
 * @returns {{ combinations: number, totalCost: number, totalDuration: number, count: number }}
 */
function hitungItineraryRekursif(destinations, n) {
  const limit = Math.max(0, Math.min(Math.floor(n), destinations.length));

  function countWays(k) {
    if (k <= 1) return 1;
    return countWays(k - 1) + countWays(k - 2);
  }

  let totalCost = 0;
  let totalDuration = 0;
  for (let i = 0; i < limit; i++) {
    const item = destinations[i];
    totalCost += item.price || 0;
    totalDuration += item.time_minutes || 0;
  }

  return {
    combinations: countWays(limit),
    totalCost,
    totalDuration,
    count: limit
  };
}

/**
 * Implementasi Iteratif (Bottom-Up Dynamic Programming) — Kompleksitas Waktu O(n).
 * Menggunakan satu loop `for` dan variabel state sebelumnya (prev2, prev1).
 *
 * @param {Array<Object>} destinations - Daftar objek destinasi wisata.
 * @param {number} n - Jumlah destinasi pertama yang diproses.
 * @returns {{ combinations: number, totalCost: number, totalDuration: number, count: number }}
 */
function hitungItineraryIteratif(destinations, n) {
  const limit = Math.max(0, Math.min(Math.floor(n), destinations.length));

  let prev2 = 1; // F(0) = 1
  let prev1 = 1; // F(1) = 1
  let combinations = 1;
  let totalCost = 0;
  let totalDuration = 0;

  for (let i = 0; i < limit; i++) {
    const item = destinations[i];
    totalCost += item.price || 0;
    totalDuration += item.time_minutes || 0;

    if (i >= 1) {
      combinations = prev1 + prev2;
      prev2 = prev1;
      prev1 = combinations;
    }
  }

  return {
    combinations,
    totalCost,
    totalDuration,
    count: limit
  };
}

/**
 * Mengukur rata-rata waktu eksekusi menggunakan performance.now()
 * dengan fase warm-up JIT dan pengulangan adaptif agar presisi hingga mikrodetik.
 *
 * @param {Function} fn - Fungsi algoritma (destinations, n) => result.
 * @param {Array<Object>} destinations - Daftar objek destinasi wisata.
 * @param {number} n - Ukuran masukan n.
 * @param {boolean} isExponential - Penanda algoritma O(2^n) untuk penyesuaian jumlah pengulangan.
 * @returns {{ result: Object, avgTimeMs: number, iterations: number }}
 */
function benchmarkAlgorithm(fn, destinations, n, isExponential = false) {
  // Warm-up JIT compiler: untuk input besar eksponensial, warm-up dengan n kecil
  // agar fungsi sudah terkompilasi tanpa memakan waktu O(2^n) dua kali.
  const warmupN = isExponential ? Math.min(n, 15) : n;
  const warmupRuns = isExponential ? 20 : 500;
  for (let w = 0; w < warmupRuns; w++) {
    fn(destinations, warmupN);
  }

  let iterations;
  if (!isExponential) {
    iterations = 50000;
  } else if (n <= 10) {
    iterations = 10000;
  } else if (n <= 16) {
    iterations = 1500;
  } else if (n <= 22) {
    iterations = 150;
  } else if (n <= 28) {
    iterations = 15;
  } else if (n <= 33) {
    iterations = 3;
  } else {
    iterations = 1;
  }

  let result = null;
  const start = performance.now();
  for (let i = 0; i < iterations; i++) {
    result = fn(destinations, n);
  }
  const elapsed = performance.now() - start;

  return {
    result,
    avgTimeMs: elapsed / iterations,
    iterations
  };
}

if (typeof window !== 'undefined') {
  window.ItineraryAlgorithms = {
    hitungItineraryRekursif,
    hitungItineraryIteratif,
    benchmarkAlgorithm
  };
  window.hitungItineraryRekursif = hitungItineraryRekursif;
  window.hitungItineraryIteratif = hitungItineraryIteratif;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    hitungItineraryRekursif,
    hitungItineraryIteratif,
    benchmarkAlgorithm
  };
}
