import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { getSignup, setSignup } from '../_lib/signupStore';

export default function UploadIdScreen() {
  const [hasCameraPermission, setHasCameraPermission] = useState(false);
  const signup = getSignup();
  const [role, setRole] = useState<number>(Number(signup.role || 0));

  const [photoUri, setPhotoUri] = useState<string | null>(signup.id1_path ?? null);
  const [photoUri2, setPhotoUri2] = useState<string | null>(signup.id2_path ?? null);
  const [imageAspect, setImageAspect] = useState<number>(4 / 3);
  const [imageAspect2, setImageAspect2] = useState<number>(4 / 3);
  const progressPercent = 0.33; // 33% filled
  const router = useRouter();


  // Do not request camera permission on mount to avoid creating promises during
  // render that can suspend Client Components. Request permission when the
  // user taps the camera button instead.

  // open camera
  const openCamera = async (slot: 1 | 2) => {
    if (!hasCameraPermission) {
      // Request permission on-demand
      const { status: camStatus } = await ImagePicker.requestCameraPermissionsAsync();
      const granted = camStatus === 'granted';
      setHasCameraPermission(granted);
      if (!granted) {
        Alert.alert('No camera access', 'Please allow camera permissions in settings.');
        return;
      }
    }
  const aspect: [number, number] = slot === 1 ? [3, 4] : [4, 3];
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect,
      quality: 0.8,
    });

    if (!result.canceled && result.assets?.length) {
      const asset = result.assets[0];
      if (slot === 1) {
        setPhotoUri(asset.uri);
        setImageAspect(asset.width / asset.height);
        const name = asset.fileName || 'ID1';
        setSignup({ id1_path: asset.uri, id1_name: name });
      } else {
        setPhotoUri2(asset.uri);
        setImageAspect2(asset.width / asset.height);
        const name = asset.fileName || (role === 3 ? 'COR' : 'ID2');
        setSignup({ id2_path: asset.uri, id2_name: name });
      }
    }
  };

  // open image library
  const pickImage = async (slot: 1 | 2) => {
    // request library permissions on-demand
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission needed',
        'We need access to your photos to select a file.'
      );
      return;
    }
  const aspect: [number, number] = slot === 1 ? [3, 4] : [4, 3];
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect,
      quality: 0.8,
    });

    if (!result.canceled && result.assets?.length) {
      const asset = result.assets[0];
      if (slot === 1) {
        setPhotoUri(asset.uri);
        setImageAspect(asset.width / asset.height);
        const name = asset.fileName || 'ID1';
        setSignup({ id1_path: asset.uri, id1_name: name });
      } else {
        setPhotoUri2(asset.uri);
        setImageAspect2(asset.width / asset.height);
        const name = asset.fileName || (role === 3 ? 'COR' : 'ID2');
        setSignup({ id2_path: asset.uri, id2_name: name });
      }
    }
  };

  useEffect(() => {
    const s = getSignup();
    setRole(Number(s.role || 0));
    setPhotoUri(s.id1_path ?? null);
    setPhotoUri2(s.id2_path ?? null);
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Upload Student ID</Text>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${Math.round(progressPercent * 100)}%` }]} />
          </View>
          <Text style={styles.subtitle}>Regulations require uploading a student identity card. Your files remain private.</Text>
        </View>

        {/* ID 1 Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>ID 1</Text>
            <Text style={styles.cardBadge}>Primary</Text>
          </View>

          <Text style={styles.cardHint}>A government-issued ID or school ID is preferred.</Text>

          <TouchableOpacity
            style={[
              styles.uploadBox,
              photoUri && { height: undefined, aspectRatio: imageAspect },
            ]}
            onPress={() => pickImage(1)}
            activeOpacity={0.85}
          >
            {photoUri ? (
              <Image
                source={{ uri: photoUri }}
                style={styles.uploadImage}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.emptyBox}>
                <Text style={styles.uploadIcon}>📷</Text>
                <Text style={styles.uploadText}>Tap to select or capture</Text>
              </View>
            )}
          </TouchableOpacity>

          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => openCamera(1)}>
              <Text style={styles.primaryBtnText}>📸 Take Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.ghostBtn} onPress={() => pickImage(1)}>
              <Text style={styles.ghostBtnText}>📁 Pick from gallery</Text>
            </TouchableOpacity>
          </View>

          {photoUri ? (
            <View style={styles.previewRow}>
              <Image source={{ uri: photoUri }} style={styles.previewThumb} />
              <View style={styles.previewMeta}>
                <Text style={styles.previewName}>Selected file</Text>
                <TouchableOpacity
                  onPress={() => { setPhotoUri(null); setSignup({ id1_path: '', id1_name: '' }); }}
                  style={styles.removeBtn}
                >
                  <Text style={styles.removeText}>Remove</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </View>

        {/* ID 2 Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>{role === 3 ? 'ID 2 (COR)' : 'ID 2'}</Text>
            <Text style={[styles.cardBadge, role === 3 ? styles.badgeImportant : null]}>{role === 3 ? 'Required' : 'Optional'}</Text>
          </View>

          <Text style={styles.cardHint}>{role === 3 ? 'Students: upload your Certificate of Registration (COR).' : 'A secondary ID helps verification.'}</Text>

          <TouchableOpacity
            style={[
              styles.uploadBox,
              photoUri2 && { height: undefined, aspectRatio: imageAspect2 },
            ]}
            onPress={() => pickImage(2)}
            activeOpacity={0.85}
          >
            {photoUri2 ? (
              <Image
                source={{ uri: photoUri2 }}
                style={styles.uploadImage}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.emptyBox}>
                <Text style={styles.uploadIcon}>📷</Text>
                <Text style={styles.uploadText}>{role === 3 ? 'Tap to select COR' : 'Tap to select file'}</Text>
              </View>
            )}
          </TouchableOpacity>

          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => openCamera(2)}>
              <Text style={styles.primaryBtnText}>{role === 3 ? '📸 Take COR' : '📸 Take Photo'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.ghostBtn} onPress={() => pickImage(2)}>
              <Text style={styles.ghostBtnText}>{role === 3 ? '📁 Pick COR' : '📁 Pick from gallery'}</Text>
            </TouchableOpacity>
          </View>

          {photoUri2 ? (
            <View style={styles.previewRow}>
              <Image source={{ uri: photoUri2 }} style={styles.previewThumb} />
              <View style={styles.previewMeta}>
                <Text style={styles.previewName}>{role === 3 ? 'Selected COR' : 'Selected file'}</Text>
                <TouchableOpacity
                  onPress={() => { setPhotoUri2(null); setSignup({ id2_path: '', id2_name: '' }); }}
                  style={styles.removeBtn}
                >
                  <Text style={styles.removeText}>Remove</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </View>

        {/* OR separator */}
        <View style={styles.orRow}>
          <View style={styles.line} />
          <Text style={styles.orText}>or</Text>
          <View style={styles.line} />
        </View>

        {/* Fallback camera */}
        <TouchableOpacity style={styles.primaryBtnFull} onPress={() => openCamera(1)}>
          <Text style={styles.primaryBtnText}>📸 Open Camera</Text>
        </TouchableOpacity>

        <View style={styles.bottomRow}>
          <Text style={styles.bottomText}>Don’t have a School ID? You can use your</Text>
          <Text style={styles.corText}> COR</Text>
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Continue CTA (kept unchanged behavior) */}
      <TouchableOpacity
        style={[styles.continueBtn, (!photoUri || !photoUri2) ? styles.continueDisabled : null]}
        onPress={() => {
          // Require both IDs
          if (!photoUri) return Alert.alert('Missing ID 1', 'Please upload ID 1.');
          if (!photoUri2) return Alert.alert('Missing ID 2', 'Please upload ID 2.');
          // ensure signup store has them
          setSignup({ id1_path: photoUri, id1_name: 'ID1' });
          setSignup({ id2_path: photoUri2, id2_name: role === 3 ? 'COR' : 'ID2' });
          router.push({ pathname: '/login/UploadOrCr' } as any);
        }}
        activeOpacity={(!photoUri || !photoUri2) ? 1 : 0.85}
      >
        <Text style={[styles.continueText, (!photoUri || !photoUri2) ? styles.continueTextDisabled : null]}>
          {(!photoUri || !photoUri2) ? 'Provide both IDs to continue' : 'CONTINUE'}
        </Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  scroll: { padding: 20, paddingTop: 36, paddingBottom: 120 },

  header: { marginBottom: 12, alignItems: 'center' },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  progressBar: {
    height: 6,
    width: '80%',
    backgroundColor: '#E6E6E6',
    borderRadius: 6,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: { backgroundColor: '#C34C4D', height: '100%' },
  subtitle: { fontSize: 13, color: '#6B7280', textAlign: 'center', paddingHorizontal: 6 },

  card: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#EEF2F6' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  cardBadge: { fontSize: 12, color: '#6B7280', backgroundColor: '#F3F4F6', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20 },
  badgeImportant: { backgroundColor: '#FEE2E2', color: '#B91C1C' },

  cardHint: { fontSize: 13, color: '#6B7280', marginBottom: 8 },

  uploadBox: {
    height: 150,
    borderWidth: 1,
    borderColor: '#E6E9EE',
    borderStyle: 'solid',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FBFCFD',
    overflow: 'hidden'
  },
  emptyBox: { alignItems: 'center' },
  uploadIcon: { fontSize: 36, marginBottom: 8 },
  uploadText: { fontSize: 15, color: '#6B7280' },
  uploadImage: { width: '100%', height: '100%' },

  actionsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, gap: 8 },
  primaryBtn: { flex: 1, backgroundColor: '#C34C4D', paddingVertical: 12, borderRadius: 10, alignItems: 'center', marginRight: 8 },
  primaryBtnFull: { marginTop: 8, backgroundColor: '#C34C4D', paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  ghostBtn: { flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E6E9EE', paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  ghostBtnText: { color: '#374151', fontWeight: '700' },

  previewRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  previewThumb: { width: 110, height: 70, borderRadius: 8, borderWidth: 1, borderColor: '#EEF2F6' },
  previewMeta: { marginLeft: 12, flex: 1 },
  previewName: { fontWeight: '700', color: '#111827' },
  removeBtn: { marginTop: 8, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#F3F4F6', borderRadius: 8, alignSelf: 'flex-start' },
  removeText: { color: '#6B7280', fontWeight: '600' },

  orRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 18 },
  line: { flex: 1, height: 1, backgroundColor: '#E6E9EE' },
  orText: { marginHorizontal: 12, color: '#9CA3AF' },

  bottomRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 12 },
  bottomText: { fontSize: 14, color: '#6B7280' },
  corText: { fontSize: 14, color: '#C34C4D', fontWeight: '700', marginLeft: 6 },

  continueBtn: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 20,
    backgroundColor: '#C34C4D',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3
  },
  continueDisabled: { backgroundColor: '#E6E9EE' },
  continueText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  continueTextDisabled: { color: '#9CA3AF' }
});