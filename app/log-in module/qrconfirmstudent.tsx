import { useRouter, useLocalSearchParams } from 'expo-router';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Buffer } from 'buffer';
import { useEffect, useState } from 'react';
import { SvgXml } from 'react-native-svg';

export default function QrGeneratedScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const qrParam = (params as any)?.qr || null;

  const [svgXml, setSvgXml] = useState<string | null>(null);
  const [isSvg, setIsSvg] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function fetchSvg() {
      if (!qrParam) return;
      const qrRaw = String(qrParam || '').trim();

      // If it's an inline SVG blob (starts with '<svg') render directly
      if (/^\s*<svg[\s\S]*>/i.test(qrRaw)) {
        setIsSvg(true);
        if (mounted) setSvgXml(qrRaw);
        return;
      }

      // If it's a data URI (data:image/svg+xml;utf8,<svg ...> or base64), decode
      if (/^data:image\/svg\+xml(;base64)?,/i.test(qrRaw) || /^data:[^,]+;base64,/i.test(qrRaw)) {
        try {
          // handle base64 or percent-encoded
          const comma = qrRaw.indexOf(',');
          const meta = qrRaw.substring(5, comma);
          const payload = qrRaw.substring(comma + 1);
          let svgText = '';
          if (/;base64/i.test(meta)) {
            if (typeof atob === 'function') {
              svgText = atob(payload);
            } else {
              svgText = Buffer.from(payload, 'base64').toString('utf8');
            }
          } else {
            svgText = decodeURIComponent(payload);
          }
          setIsSvg(true);
          if (mounted) setSvgXml(svgText);
        } catch (e) {
          setIsSvg(false);
        }
        return;
      }

      // Otherwise treat as a URL and fetch; allow relative URLs that the caller already normalized
      try {
        const resp = await fetch(qrRaw, { method: 'GET' });
        const ct = resp.headers.get('content-type') || '';
        if (ct.includes('image/svg') || ct.includes('xml') || /<svg[\s\S]*>/i.test(await resp.clone().text())) {
          const text = await resp.text();
          if (mounted) { setIsSvg(true); setSvgXml(text); }
        } else {
          if (mounted) setIsSvg(false);
        }
      } catch (e) {
        if (mounted) setIsSvg(false);
      }
    }
    fetchSvg();
    return () => { mounted = false; };
  }, [qrParam]);

  const qrSource = qrParam ? { uri: String(qrParam) } : require('../../assets/images/qr-code.png');

  const isPending = params && (params as any).pending === '1';

  return (
    <View className="flex-1 items-center justify-center bg-white px-6">
      {/* BulSU Logo */}
      <Image
        source={require('../../assets/images/bulsu-logo.png')} // adjust path as needed
        className="w-24 h-24 mb-6"
        resizeMode="contain"
      />

      {/* Heading */}
      <Text className="text-2xl font-bold text-center text-black mb-4">
        Congratulations!
      </Text>

      {/* QR Code - hide when pending to focus user on review message */}
      {!isPending ? (
        <View className="w-64 h-64 mb-6 items-center justify-center">
          {qrParam && isSvg && svgXml ? (
            <SvgXml xml={svgXml} width="100%" height="100%" />
          ) : (
            <Image
              source={qrSource}
              style={{ width: 256, height: 256 }}
              resizeMode="contain"
            />
          )}
        </View>
      ) : (
        <View className="w-full mb-6 px-4">
          <View className="p-4 rounded border border-yellow-400 bg-yellow-50">
            <Text className="text-lg font-semibold text-yellow-800">Submitted for review</Text>
            <Text className="text-sm text-yellow-800 mt-2">Your account and documents have been submitted and are awaiting manual review. We will notify you by email or SMS once the review is complete.</Text>
          </View>
        </View>
      )}

      {/* Caption - show different message when pending */}
      <Text className="text-base text-gray-600 text-center mb-6">
        {isPending
          ? 'You are now pending review. We will notify you when your account is approved. No action is required at this time.'
          : 'Your account is ready. Save this QR for entry.'}
      </Text>

      {/* Next: lead user to Login screen */}
      <TouchableOpacity
        className="bg-red-600 rounded-full py-3 px-8"
        onPress={() => router.replace('/login/login')}
      >
        <Text className="text-white font-semibold text-base">GO TO LOGIN</Text>
      </TouchableOpacity>
    </View>
  );
}