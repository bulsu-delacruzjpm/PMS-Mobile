const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

function log(...args) {
  console.log('[ensure-lightningcss]', ...args);
}

try {
  // If lightningcss isn't installed, this will be a no-op but keep build moving.
  log('Attempting to rebuild lightningcss native binary...');
  // Use --update-binary to attempt downloading prebuilt binary when available.
  execSync('npm rebuild lightningcss --update-binary', { stdio: 'inherit' });
  log('npm rebuild finished.');
} catch (err) {
  // Don't fail the whole install; just warn so EAS build can continue.
  log('npm rebuild lightningcss failed:', err && err.message);
  try {
    // Try a fallback: run the postinstall shipped with lightningcss (if present)
    const lp = path.join('node_modules', 'lightningcss', 'install.js');
    if (fs.existsSync(lp)) {
      log('Running lightningcss install.js fallback...');
      execSync(`node "${lp}"`, { stdio: 'inherit' });
      log('Fallback install script ran.');
    }
  } catch (err2) {
    log('Fallback install also failed:', err2 && err2.message);
  }
}

log('ensure-lightningcss finished.');
