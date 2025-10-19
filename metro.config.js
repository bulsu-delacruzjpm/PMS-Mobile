const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Try to load the nativewind metro plugin. In some CI/build environments
// the native lightningcss binary is not available (causes "Cannot find
// module '../lightningcss.linux-x64-gnu.node'"). When that happens,
// fall back to the default metro config so the build/export can continue.
try {
	const nativewindMetro = require('nativewind/metro');
	// nativewind/metro may export the helper directly or as a named export.
	// Support both shapes: `module.exports = fn` and `module.exports = { withNativeWind: fn }`.
	const withNativeWind =
		(typeof nativewindMetro === 'function' && nativewindMetro) ||
		nativewindMetro.withNativeWind ||
		(nativewindMetro.default && nativewindMetro.default.withNativeWind);

	if (typeof withNativeWind === 'function') {
		module.exports = withNativeWind(config, { input: './app/globals.css' });
	} else {
		// If shape is unexpected, warn and fall back to default config.
		// eslint-disable-next-line no-console
		console.warn('nativewind/metro loaded but did not export a usable function. Skipping plugin.');
		module.exports = config;
	}
} catch (err) {
	// eslint-disable-next-line no-console
	console.warn('nativewind/metro not available, skipping plugin:', err && err.message);
	module.exports = config;
}