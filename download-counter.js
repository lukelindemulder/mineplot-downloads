const counter = document.querySelector('#download-total');
const counterNote = document.querySelector('#download-counter-note');
const baseline = 108;
const cacheKey = 'mineplot-total-downloads';
const refreshInterval = 5 * 60 * 1000;
let total = baseline, lastAttempt = 0, pending = false;

try {
  const saved = JSON.parse(localStorage.getItem(cacheKey));
  if (Number.isSafeInteger(saved?.total) && saved.total >= baseline) total = saved.total;
} catch {}
counter.textContent = total.toLocaleString();

async function refreshDownloads() {
  if (document.hidden || pending || Date.now() - lastAttempt < refreshInterval) return;
  pending = true;
  lastAttempt = Date.now();
  try {
    let downloads = 0;
    for (let page = 1; ; page++) {
      const response = await fetch(`https://api.github.com/repos/lukelindemulder/mineplot-downloads/releases?per_page=100&page=${page}`, {
        headers: { Accept: 'application/vnd.github+json' },
        credentials: 'omit', signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error('Download totals unavailable');
      const releases = await response.json();
      if (!Array.isArray(releases)) throw new Error('Invalid release list');
      for (const release of releases) {
        if (release.draft) continue;
        if (!Array.isArray(release.assets)) throw new Error('Invalid release assets');
        for (const asset of release.assets) {
          // Include installers and archives across stable and preview releases.
          if (!/^MinePlot-(?:Setup-.*\.exe|.*-windows-.*\.zip|.*-macos-.*\.zip|.*-linux-.*\.(?:AppImage|tar\.gz))$/.test(asset.name)) continue;
          if (!Number.isSafeInteger(asset.download_count) || asset.download_count < 0) throw new Error('Invalid download count');
          downloads += asset.download_count;
        }
      }
      if (releases.length < 100) break;
    }
    if (!Number.isSafeInteger(downloads)) throw new Error('Invalid download total');
    total = Math.max(baseline, downloads);
    counter.textContent = total.toLocaleString();
    counterNote.textContent = 'Across all releases';
    counterNote.title = 'Updated ' + new Date().toLocaleString();
    try { localStorage.setItem(cacheKey, JSON.stringify({ total })); } catch {}
  } catch {
    counterNote.textContent = 'Last known total';
    counterNote.title = 'The total refreshes automatically when GitHub is available.';
  } finally {
    pending = false;
  }
}
void refreshDownloads();
setInterval(() => { void refreshDownloads(); }, refreshInterval);
document.addEventListener('visibilitychange', () => { void refreshDownloads(); });
