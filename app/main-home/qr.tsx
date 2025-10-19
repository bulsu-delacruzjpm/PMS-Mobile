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
				candidates.push(d?.qr);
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

	if (loading) {
		return (
			<View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
				<ActivityIndicator size="large" />
			</View>
		);
	}

	return (
		<ScrollView contentContainerStyle={styles.container}>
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
				<Text style={styles.downloadText}>DOWNLOAD</Text>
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
		backgroundColor: '#C34C4D',
		paddingVertical: 12,
		paddingHorizontal: 40,
		borderRadius: 6,
	},
	downloadText: {
		color: '#fff',
		fontSize: 16,
		fontWeight: 'bold',
	},
});
