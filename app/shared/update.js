// Optional Android update checker. Desktop Windows updates are handled by Electron.
const OWNER = 'atulbuildapp';
const REPO = 'girvi-khata';

function newerVersion(current, latest) {
  const a = String(current || '0').split('.').map(x => Number.parseInt(x, 10) || 0);
  const b = String(latest || '0').replace(/^v/i, '').split('.').map(x => Number.parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0, y = b[i] || 0;
    if (y > x) return true;
    if (y < x) return false;
  }
  return false;
}

export async function checkAndroidUpdate(appName) {
  const bridge = window.AndroidBridge;
  if (!bridge || typeof bridge.getVersion !== 'function') return;
  try {
    const current = bridge.getVersion();
    const response = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/releases/latest`, {
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' }
    });
    if (!response.ok) return;
    const release = await response.json();
    const latest = String(release.tag_name || '').replace(/^v/i, '');
    if (!latest || !newerVersion(current, latest)) return;

    const assetName = appName === 'developer' ? 'developer.apk' : 'girvi.apk';
    const asset = (release.assets || []).find(item => item.name === assetName);
    if (!asset?.browser_download_url) return;

    const yes = window.confirm(
      `नया अपडेट उपलब्ध है!\n\nवर्तमान Version: ${current}\nनया Version: ${latest}\n\nअभी अपडेट करें?`
    );
    if (yes) bridge.downloadAndInstall(asset.browser_download_url);
  } catch (error) {
    console.warn('Update check skipped:', error);
  }
}
