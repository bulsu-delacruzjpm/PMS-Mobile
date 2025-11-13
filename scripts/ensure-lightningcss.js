#!/usr/bin/env node
// Lightweight guard script to satisfy postinstall in environments where the real helper is missing.
// It will try to require 'lightningcss' (if installed) and otherwise exit successfully so npm doesn't fail.

try {
  // Try to detect lightningcss; if present, report and exit 0.
  require('lightningcss');
  // eslint-disable-next-line no-console
  console.log('ensure-lightningcss: lightningcss is present.');
  process.exit(0);
} catch (e) {
  // If not present, just warn and exit 0 so install can continue.
  // eslint-disable-next-line no-console
  console.warn('ensure-lightningcss: lightningcss not found; skipping optional step.');
  process.exit(0);
}