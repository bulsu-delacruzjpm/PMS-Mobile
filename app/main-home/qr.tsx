import React from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, ActivityIndicator, View, Alert, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
// We import these at runtime where available to avoid build-time issues on web
let MediaLibrary: typeof import('expo-media-library') | null = null;
let Sharing: typeof import('expo-sharing') | null = null;
let Clipboard: typeof import('expo-clipboard') | null = null;
import { SvgXml } from 'react-native-svg';
import { apiFetch, API_BASE } from '../_lib/api';
import { useRouter } from 'expo-router';

export default function QRCodeScreen() {
	const router = useRouter();
	const [loading, setLoading] = React.useState(true);
	const [qrUrl, setQrUrl] = React.useState<string | null>(null);
	const [qrSvg, setQrSvg] = React.useState<string | null>(null);
	const [username, setUsername] = React.useState<string | null>(null);
	const [downloading, setDownloading] = React.useState(false);
	const [downloadProgress, setDownloadProgress] = React.useState<number | null>(null);
	const [userId, setUserId] = React.useState<number | null>(null);
	const [qrExpired, setQrExpired] = React.useState<boolean>(false);
	const [alertedExpired, setAlertedExpired] = React.useState<boolean>(false);
	const [qrExpiresAt, setQrExpiresAt] = React.useState<Date | null>(null);
	const [remainingSeconds, setRemainingSeconds] = React.useState<number | null>(null);

	// Parse various server datetime formats into a JS Date or null
	function parseExpires(value: any): Date | null {
		if (!value) return null;
		try {
			// Common case: ISO-like string or 'YYYY-MM-DD HH:mm:ss'
			let s = String(value).trim();
			let d = new Date(s);
			if (!isNaN(d.getTime())) return d;
			// Try converting space to T (e.g. '2025-11-13 12:34:56' -> '2025-11-13T12:34:56')
			s = s.replace(' ', 'T');
			d = new Date(s);
			if (!isNaN(d.getTime())) return d;
			// As last resort, treat as UTC by appending Z
			d = new Date(s + 'Z');
			if (!isNaN(d.getTime())) return d;
		} catch (e) {
			// ignore
		}
		return null;
	}

	React.useEffect(() => {
		let mounted = true;
		(async () => {
			try {
				const res = await apiFetch('/api/settings/profile');
				if (!mounted) return;

				try { console.log('[QR] profile response ->', res); } catch (e) {}

				const payload = (res && (res.data ?? res)) || res;
				const candidates: Array<string | undefined> = [];
				const d = payload?.data ?? payload;
				// save user id for regenerate endpoint
				// robust user id extraction across different backend shapes
				function extractUserId(resp: any, top: any) {
					const cand = [
						// common shapes
						top?.user?.id,
						top?.user_id,
						resp?.user?.id,
						resp?.user_id,
						resp?.id,
						top?.id,
						// nested variations
						resp?.data?.user?.id,
						resp?.data?.user_id,
						resp?.userDetail?.user_id,
						resp?.user?.user_id,
					];
					for (const v of cand) {
						if (v !== undefined && v !== null && v !== '') return Number(v);
					}
					return null;
				}

				const uid = extractUserId(payload, d);
				// debug log to help diagnose missing ID issues
				try { console.log('[QR] extracted userId ->', uid, 'from payload:', payload); } catch(e){}
				if (uid && mounted) setUserId(uid);

				candidates.push(d?.qr);
				// also accept explicit url/path fields returned by some backend endpoints
				candidates.push(payload?.url);
				candidates.push(payload?.path);
				candidates.push(d?.url);
				candidates.push(d?.path);
				candidates.push(d?.qr_path);
				candidates.push(d?.qr_url);
				// Account for backend naming variants (snake_case `user_details` and singular variants)
				candidates.push(d?.user_details?.qr_path);
				candidates.push(d?.user_details?.qr_url);
				candidates.push(d?.user?.userDetail?.qr_path);
				candidates.push(d?.user?.user_detail?.qr_path);
				candidates.push(d?.user?.qr);
				candidates.push(d?.userDetail?.qr_path);
				candidates.push(res?.userDetail?.qr_path);
				candidates.push(res?.user?.userDetail?.qr_path);

				const found = candidates.find(c => !!c) || null;
				if (found && mounted) {
					let urlStr = String(found);
					if (!/^https?:\/\//i.test(urlStr)) {
						const base = (API_BASE || '').replace(/\/$/, '');
						if (urlStr.startsWith('/storage')) {
							urlStr = base + urlStr;
						} else if (/^storage\//i.test(urlStr) || /^[a-z0-9_\-]+\//i.test(urlStr)) {
							urlStr = base + '/storage/' + urlStr.replace(/^\/+/, '');
						} else {
							urlStr = base + '/storage/' + urlStr.replace(/^\/+/, '');
						}
					}

					// If server returned an absolute URL pointing to localhost/127.0.0.1 (unreachable by device),
					// rewrite the host to the resolved API_BASE so device can fetch it.
					try {
						if (/^https?:\/\//i.test(urlStr)) {
							const apiBase = (API_BASE || '').replace(/\/+$/, '');
							// replace host portion with API_BASE host (keeps path/query)
							urlStr = urlStr.replace(/^https?:\/\/[^\/]+/, apiBase);
						}
					} catch (e) {
						// ignore rewrite errors
					}

					setQrUrl(urlStr);

					// If the QR is an SVG file, fetch the XML so we can render it via SvgXml
					try {
						if (/\.svg($|\?)/i.test(urlStr)) {
							const r = await fetch(urlStr);
							if (r.ok) {
								const text = await r.text();
								if (mounted) setQrSvg(text);
							}
						}
					} catch (e) {
						// ignore fetch errors for svg preview; Image fallback will still work for some platforms
						console.warn('[QR] svg fetch failed', e);
					}
				}

				// detect expiry from returned details (if provided)
				try {
					const details = d?.userDetail ?? d?.user_details ?? d?.user?.userDetail ?? payload?.userDetail ?? null;
					const expiresRaw = details?.qr_expires_at || details?.qrExpiresAt || payload?.expires_at || null;
					const parsed = parseExpires(expiresRaw);
					if (parsed) {
						if (mounted) setQrExpiresAt(parsed);
						const now = new Date();
						const secs = Math.max(0, Math.floor((parsed.getTime() - now.getTime()) / 1000));
						if (secs <= 0) {
							if (mounted) setQrExpired(true);
							if (!alertedExpired) {
								Alert.alert('QR Expired', 'Your QR code has expired. Tap Regenerate to create a new one.');
								setAlertedExpired(true);
							}
						} else {
							if (mounted) {
								setQrExpired(false);
								setRemainingSeconds(secs);
							}
						}
					}
				} catch (e) {
					// ignore
				}

				const name = d?.user?.name || d?.user?.username || d?.user?.email || d?.name || d?.username || null;
				if (name && mounted) setUsername(name as string);
			} catch (err: any) {
				// If unauthorized, redirect to login
				try {
					if (err && err.status === 401) {
						try { router.push('/log-in module/login'); } catch (e) {}
						return;
					}
				} catch (e) {}

				try { console.warn('[QR] load failed', err); Alert.alert('QR', 'Unable to load QR. Please login.'); } catch (e) {}
			} finally {
				if (mounted) setLoading(false);
			}
		})();
		return () => { mounted = false; };
	}, []);

	// Countdown interval to update remainingSeconds
	React.useEffect(() => {
	    if (!qrExpiresAt) {
	        setRemainingSeconds(null);
	        return;
	    }
	    // update immediately
	    const update = () => {
	        const secs = Math.max(0, Math.floor((qrExpiresAt.getTime() - Date.now()) / 1000));
	        setRemainingSeconds(secs);
	        if (secs <= 0) {
	            setQrExpired(true);
	        }
	    };
	    update();
	    const t = setInterval(update, 1000);
	    return () => clearInterval(t);
	}, [qrExpiresAt]);

	async function regenerate() {
		if (!userId) { Alert.alert('Regenerate', "Can't determine user ID"); return; }
		setLoading(true);
		try {
			const r = await apiFetch(`/api/users/${userId}/qr`, { method: 'POST' });
			// server returns url, payload, expires_at
			if (r?.url) {
				// Normalize/rewrite URL to API_BASE if needed (same logic as profile loader)
				let newUrl = String(r.url);
				try {
					if (!/^https?:\/\//i.test(newUrl)) {
						const base = (API_BASE || '').replace(/\/$/, '');
						if (newUrl.startsWith('/storage')) {
							newUrl = base + newUrl;
						} else if (/^storage\//i.test(newUrl) || /^[a-z0-9_\-]+\//i.test(newUrl)) {
							newUrl = base + '/storage/' + newUrl.replace(/^\/+/, '');
						} else {
							newUrl = base + '/storage/' + newUrl.replace(/^\/+/, '');
						}
					} else {
						const apiBase = (API_BASE || '').replace(/\/+$/, '');
						newUrl = newUrl.replace(/^https?:\/\/[^\/]+/, apiBase);
					}
				} catch (e) {
					// ignore
				}
				setQrUrl(newUrl);

				// handle expires_at returned by the server
				if (r?.expires_at) {
					try {
						const exp = parseExpires(r.expires_at);
						if (exp) {
							setQrExpiresAt(exp);
							const now = Date.now();
							const secs = Math.max(0, Math.floor((exp.getTime() - now) / 1000));
							setRemainingSeconds(secs);
							setQrExpired(secs <= 0);
						}
					} catch (e) { /* ignore */ }
				} else {
					// If server didn't return expiry, clear previous expiry state
					setQrExpiresAt(null);
					setRemainingSeconds(null);
					setQrExpired(false);
				}

				// fetch svg if svg
				if (/\.svg($|\?)/i.test(newUrl)) {
					try {
						const rr = await fetch(newUrl);
						if (rr.ok) setQrSvg(await rr.text());
					} catch (e) { console.warn('[QR] svg fetch after regen failed', e); }
				}

				// reset alerted flag after successful regenerate
				setAlertedExpired(false);
				Alert.alert('Regenerate', 'New QR generated');
			} else {
				Alert.alert('Regenerate', 'Unable to generate new QR');
			}
		} catch (e:any) {
			console.warn('[QR] regenerate failed', e);
			Alert.alert('Regenerate', 'Failed: ' + (e?.message ?? String(e)));
		} finally {
			setLoading(false);
		}
	}

	if (loading) {
		return (
			<View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
				<ActivityIndicator size="large" />
			</View>
		);
	}

	return (
		<ScrollView contentContainerStyle={styles.container}>
			{/* Expiry countdown */}
			{qrExpiresAt ? (
				<Text style={{ marginBottom: 8, color: qrExpired ? '#d00' : '#444' }}>
					{qrExpired ? 'QR expired' : `Expires in: ${remainingSeconds !== null ? Math.floor((remainingSeconds/60)).toString().padStart(2,'0') + ':' + String(remainingSeconds % 60).padStart(2,'0') : 'calculating...'}`}
				</Text>
			) : null}

			<Image source={require('../../assets/images/bulsu-logo.png')} style={styles.profileImage} />

			<Text style={styles.username}>{username ? `@${username}` : ''}</Text>

			<Text style={styles.generatedLabel}>QR Code Generated!</Text>

			{qrUrl ? (
				qrSvg ? (
					// Render inline SVG when available
					<SvgXml xml={qrSvg} width={220} height={220} />
				) : (
					// Fallback to Image for non-SVG or if svg fetch failed
					<Image source={{ uri: qrUrl }} style={styles.qrCode} />
				)
			) : (
				<View style={[styles.qrCode, { justifyContent: 'center', alignItems: 'center' }]}> 
					<Text>No QR available</Text>
				</View>
			)}

			<Text style={styles.usageNote}>Start using it for hassle-free entry</Text>

			<TouchableOpacity
				style={styles.downloadButton}
				onPress={async () => {
					if (!qrUrl) { Alert.alert('Download', 'No QR available'); return; }
					// Prevent concurrent downloads
					if (downloading) return;
					setDownloading(true);
					setDownloadProgress(null);
					try {
						// Compose a local filename
						const extMatch = qrUrl.match(/\.(svg|png|jpe?g|webp)(?:[?#]|$)/i);
						const ext = extMatch ? extMatch[1].toLowerCase() : (qrSvg ? 'svg' : 'png');
						const fileName = `pms-qr-${Date.now()}.${ext}`;
						const cacheDir = FileSystem.cacheDirectory || FileSystem.documentDirectory || FileSystem.cacheDirectory;
						const localPath = (cacheDir || FileSystem.cacheDirectory) + fileName;

						// Download with progress
						const downloadResumable = FileSystem.createDownloadResumable(
							qrUrl,
							localPath,
							{},
							(progress) => {
								if (progress && progress.totalBytesExpectedToWrite > 0) {
									const pct = Math.round((progress.totalBytesWritten / progress.totalBytesExpectedToWrite) * 100);
									setDownloadProgress(pct);
								}
							}
						);

						const res = await downloadResumable.downloadAsync();
						const uri = (res && (res as any).uri) || (res as any)?.localUri || null;
						setDownloadProgress(100);

						// Try to save to gallery (MediaLibrary) if available
						let saved = false;
						try {
							// dynamic import so web builds without the package don't fail
							if (!MediaLibrary) MediaLibrary = await import('expo-media-library').catch(() => null);
							if (MediaLibrary) {
								const perm = await MediaLibrary.requestPermissionsAsync();
								if (perm.status === 'granted' && uri) {
									const asset = await MediaLibrary.createAssetAsync(uri);
									saved = !!asset;
								}
							}
						} catch (e) {
							console.warn('[QR] save to gallery failed', e);
						}

						if (saved) {
							Alert.alert('Download', 'QR saved to your gallery.');
						} else {
							// Try sharing via native share dialog
							// try share
							if (!Sharing) Sharing = await import('expo-sharing').catch(() => null);
							if (Sharing && (await Sharing.isAvailableAsync()) && uri) {
								try {
									await Sharing.shareAsync(uri);
									setDownloading(false);
									return;
								} catch (e) {
									console.warn('[QR] share failed', e);
								}
							}

							// Last fallback: copy URL to clipboard (for web or when file ops fail)
							try {
								if (!Clipboard) Clipboard = await import('expo-clipboard').catch(() => null);
								if (Clipboard) {
									await Clipboard.setStringAsync(qrUrl);
									Alert.alert('Download', 'Unable to save locally. The QR URL has been copied to your clipboard.');
								} else {
									Alert.alert('Download', 'Unable to save or share QR, and clipboard is unavailable.');
								}
							} catch (e) {
								Alert.alert('Download', 'Unable to save or share QR.');
							}
						}
					} catch (e:any) {
						console.warn('[QR] download failed', e);
						Alert.alert('Download', 'Download failed: ' + (e?.message ?? String(e)));
					} finally {
						setDownloading(false);
						setDownloadProgress(null);
					}
				}}
			>
				<Text style={styles.downloadText}>Take a screenshot</Text>
			</TouchableOpacity>

			{/* Regenerate button visible when QR is expired or always available */}
			<TouchableOpacity style={[styles.downloadButton, { marginTop: 12, backgroundColor: '#eee' }]} onPress={regenerate}>
				<Text style={[styles.downloadText, { color: '#000' }]}>Regenerate</Text>
			</TouchableOpacity>
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	container: {
		alignItems: 'center',
		paddingVertical: 40,
		backgroundColor: '#fff',
	},
	profileImage: {
		width: 100,
		height: 100,
		borderRadius: 50,
		marginBottom: 12,
	},
	username: {
		fontSize: 18,
		fontWeight: 'bold',
		color: '#333',
		marginBottom: 8,
	},
	generatedLabel: {
		fontSize: 16,
		color: '#666',
		marginBottom: 20,
	},
	qrCode: {
		width: 220,
		height: 220,
		marginBottom: 20,
	},
	usageNote: {
		fontSize: 14,
		color: '#444',
		marginBottom: 30,
	},
	downloadButton: {
		backgroundColor: '#FFFFFF',
		paddingVertical: 12,
		paddingHorizontal: 40,
		borderRadius: 6,
	},
	downloadText: {
		color: '#000000',
		fontSize: 16,
		fontWeight: 'bold',
	},
});
