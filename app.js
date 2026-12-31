const palettes = ['forest', 'ocean', 'amethyst', 'ember'];
function setTheme(theme) {
  if (!palettes.includes(theme)) return;
  document.body.dataset.color = theme;
  document.querySelectorAll('[data-theme]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.theme === theme)));
  try { localStorage.setItem('mineplot-website-theme', theme); } catch {}
}
try { setTheme(localStorage.getItem('mineplot-website-theme') || 'forest'); } catch {}
document.querySelectorAll('[data-theme]').forEach(button => button.addEventListener('click', () => setTheme(button.dataset.theme)));

const previewTabs = [...document.querySelectorAll('[role="tab"][aria-controls]')];
function selectPreview(tab) {
  for (const candidate of previewTabs) {
    const selected = candidate === tab;
    candidate.setAttribute('aria-selected', String(selected));
    candidate.tabIndex = selected ? 0 : -1;
    document.getElementById(candidate.getAttribute('aria-controls')).hidden = !selected;
  }
}
for (const [index, tab] of previewTabs.entries()) {
  tab.addEventListener('click', () => selectPreview(tab));
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? previewTabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + previewTabs.length) % previewTabs.length;
    selectPreview(previewTabs[next]);
    previewTabs[next].focus();
  });
}
document.querySelectorAll('a[href="#inside"]').forEach(link => link.addEventListener('click', () => {
  const tab = document.querySelector('#tab-servers');
  if (tab) selectPreview(tab);
}));

const platforms = {
  macos: { title: 'macOS · Apple silicon', label: 'macOS', format: 'ZIP · Apple silicon', description: 'For Macs with an M-series chip. Extract the ZIP and move MinePlot to Applications. Intel Macs are not supported.' },
  windows: { title: 'Windows · 64-bit', label: 'Windows', format: 'Installer · x64', description: 'Install MinePlot for Windows 10 or 11 (64-bit).' },
  linux: { title: 'Linux · 64-bit', label: 'Linux', format: 'AppImage · x64', description: 'Allow execution as a program in the AppImage’s file properties, then open it. Requires a compatible desktop environment.' },
};
const platformButtons = [...document.querySelectorAll('[data-platform]')];
const downloadButton = document.querySelector('#download-launcher');
const downloadStatus = document.querySelector('#download-status');
const checksumsLink = document.querySelector('#checksums-link');
let selectedPlatform = 'macos';
let release;
downloadButton.disabled = true;
function validRelease(value) {
  if (!value || value.schemaVersion !== 1 || value.public !== true || !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(value.repository) || !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(value.version) || value.tag !== `v${value.version}` || value.channel !== 'latest' || value.signing?.macSigned !== true) throw new Error('Release information is invalid.');
  const base = `https://github.com/${value.repository}/releases/`;
  if (value.releaseUrl !== `${base}tag/${value.tag}` || value.checksumsUrl !== `${base}download/${value.tag}/SHA256SUMS.txt`) throw new Error('Release information is invalid.');
  for (const platform of Object.keys(platforms)) {
    const item = value.platforms?.[platform];
    if (platform === 'windows' && !item && value.windowsPaused === true) continue;
    const names = platform === 'windows' ? [`MinePlot-Setup-${value.version}-x64.exe`] : platform === 'linux' ? [`MinePlot-${value.version}-linux-x64.AppImage`, `MinePlot-${value.version}-linux-x86_64.AppImage`] : [`MinePlot-${value.version}-arm64.zip`, `MinePlot-${value.version}-macos-arm64.zip`];
    if (!item || !names.includes(item.filename) || item.url !== `${base}download/${value.tag}/${encodeURIComponent(item.filename)}` || !/^[a-f0-9]{64}$/i.test(item.sha256) || !Number.isSafeInteger(item.bytes) || item.bytes <= 0 || item.bytes > 2 * 1024 ** 3) throw new Error('Release information is invalid.');
  }
  return value;
}
function selectPlatform(platform) {
  if (!platforms[platform]) return;
  selectedPlatform = platform;
  const value = platforms[platform];
  document.querySelector('#platform-info strong').textContent = value.title;
  document.querySelector('#platform-info p').textContent = platform === 'windows' && release?.windowsPaused ? 'Windows downloads are temporarily paused while we review security warnings.' : platform === 'windows' && release && !release.signing.windowsSigned ? 'Unsigned Windows installer. Windows may show an unknown-publisher warning. If your browser or antivirus reports malware, stop and report the detection.' : value.description;
  platformButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.platform === platform)));
  const underReview = platform === 'windows' && Boolean(release?.windowsPaused);
  downloadButton.disabled = !release || underReview;
  if (underReview) {
    downloadButton.textContent = 'Windows download under review';
  } else {
    downloadButton.replaceChildren(document.createTextNode(`↓  Download for ${value.label} `));
    const format = document.createElement('span');
    format.textContent = value.format;
    downloadButton.append(format);
  }
  if (!release) return;
  const note = underReview ? 'Windows downloads paused' : platform === 'macos' ? 'Signed and notarized · ' + value.format : platform === 'windows' ? (release.signing.windowsSigned ? 'Signed · ' : 'Unsigned · Manual updates · ') + value.format : value.format;
  document.querySelector('#release-note').textContent = `v${release.version} · ${note}`;
  checksumsLink.href = release.checksumsUrl;
  const item = release.platforms[platform];
  checksumsLink.title = item ? `${item.filename}\nSHA-256: ${item.sha256}` : 'Windows downloads are under security review.';
  downloadStatus.textContent = '';
}
function updateDirectDownloads(value) {
  const links = document.querySelector('.direct-download-links');
  if (!links) return;
  links.replaceChildren(...Object.entries(platforms).map(([platform, info]) => {
    const available = value.platforms[platform] && !(platform === 'windows' && value.windowsPaused);
    const link = document.createElement(available ? 'a' : 'span');
    link.dataset.directPlatform = platform;
    link.textContent = info.title;
    if (!available) link.append(' · under review');
    else if (platform === 'windows' && !value.signing.windowsSigned) link.append(' · unsigned');
    if (available) { link.href = value.platforms[platform].url; link.rel = 'noopener noreferrer'; }
    return link;
  }));
  document.querySelector('#direct-download-version').textContent = `Published version ${value.version}`;
}
platformButtons.forEach(button => button.addEventListener('click', () => selectPlatform(button.dataset.platform)));
const os = navigator.userAgentData?.platform || navigator.platform || '';
selectPlatform(/win/i.test(os) ? 'windows' : /linux/i.test(os) && !/android/i.test(navigator.userAgent) ? 'linux' : 'macos');
document.querySelector('#year').textContent = new Date().getFullYear();
downloadButton.addEventListener('click', () => {
  if (!release || downloadButton.disabled) return;
  const item = release.platforms[selectedPlatform];
  // The counter is independent of downloading, so an outage cannot block a file.
  if (document.body.dataset.websiteTracking === 'true') {
    const counter = new URL('https://api.mineplotlauncher.com/website-downloads');
    counter.searchParams.set('platform', selectedPlatform);
    counter.searchParams.set('version', release.version);
    void fetch(counter, { method: 'POST', keepalive: true, credentials: 'omit', signal: AbortSignal.timeout(5000) }).catch(() => {});
  }
  const link = document.createElement('a');
  link.href = item.url; link.rel = 'noopener noreferrer';
  document.body.append(link); link.click(); link.remove();
  downloadStatus.textContent = `Starting the ${platforms[selectedPlatform].label} download from GitHub. Use Release details & SHA-256 to verify your download.`;
});
(async () => {
  try {
    let published;
    try {
      const text = document.querySelector('#published-release')?.textContent;
      if (text && text.length <= 32768) published = validRelease(JSON.parse(text));
    } catch {}
    if (published) {
      release = published;
      selectPlatform(selectedPlatform);
    }
    let text;
    try {
      const response = await fetch('release.json', { cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error('Release information is unavailable.');
      text = await response.text();
    } catch (error) {
      if (!published) throw error;
    }
    // A received manifest must still pass validation before enabling downloads.
    if (text !== undefined) {
      if (text.length > 32768) throw new Error('Release information is invalid.');
      release = validRelease(JSON.parse(text));
    }
    document.querySelectorAll('[data-release-version]').forEach(element => { element.textContent = `v${release.version}`; });
    updateDirectDownloads(release);
    selectPlatform(selectedPlatform);
  } catch {
    release = undefined;
    downloadButton.disabled = true;
    downloadStatus.textContent = 'Downloads are temporarily unavailable. Please try again shortly.';
    document.querySelector('#release-note').textContent = 'You can also get MinePlot from the published releases below.';
    checksumsLink.href = 'https://github.com/lukelindemulder/mineplot-downloads/releases';
    checksumsLink.textContent = 'View downloads on GitHub ↗';
    checksumsLink.removeAttribute('title');
    const direct = document.querySelector('.direct-downloads');
    if (direct) direct.open = true;
  }
})();
