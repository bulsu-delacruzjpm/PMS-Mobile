import React, { useEffect, useState } from 'react';
import { 
  View, 
  Text, 
  TouchableOpacity, 
  ActivityIndicator, 
  TextInput, 
  ScrollView, 
  StyleSheet,
  StatusBar // Import StatusBar
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
// We still need PrimaryButton for the cards, but not Header
import { Card, PrimaryButton } from '../components/ui'; 
import { apiFetch } from '../_lib/api';
import { useRouter } from 'expo-router';

export default function GuardHome() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [layouts, setLayouts] = useState<any[]>([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let mounted = true;
    async function loadLayouts() {
      setLoading(true);
      try {
        const res = await apiFetch('/api/parking-layouts');
        const data = res?.data || res;
        if (!mounted) return;
        setLayouts(data || []);
      } catch (e) {
        setLayouts([]);
      }
      setLoading(false);
    }
    loadLayouts();
    return () => { mounted = false; };
  }, []);

  const filtered = layouts.filter((l:any) => (l.name || '').toLowerCase().includes(query.toLowerCase()));

  return (
    <View style={styles.container}>
      {/* Set status bar text to light for the red background */}
      <StatusBar barStyle="light-content" />

      {/* New header based on your image and unused styles */}
      <View style={styles.headerBackground}>
        <Text style={styles.title}>Available Parkings</Text>
        <View style={styles.searchWrap}>
          <TextInput
            placeholder="Search layouts..."
            value={query}
            onChangeText={setQuery}
            style={styles.searchInput}
            placeholderTextColor="#9CA3AF" // Added for better UI
          />
        </View>
      </View>

      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator size="large" /></View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
          {filtered.map((layout: any) => (
            <Card key={layout.id} style={styles.card}>
              <View style={styles.cardRow}>
                <View>
                  <Text style={styles.cardTitle}>{layout.name}</Text>
                  <Text style={styles.cardMeta}>{layout.occupied}/{layout.total} occupied</Text>
                </View>
                <PrimaryButton title="Open" onPress={() => router.push({ pathname: '/parking-assignment/[id]', params: { id: String(layout.id) } } as any)} />
              </View>
            </Card>
          ))}
        </ScrollView>
      )}

      {/* Floating Action Buttons */}
      <View style={{ position: 'absolute', right: 20, bottom: 24, flexDirection: 'row', gap: 12 }}>
        <TouchableOpacity
          style={[styles.iconButton, { backgroundColor: '#10B981' }]} // Contacts (Green)
          onPress={() => router.push('/contacts')}
          accessibilityLabel="Contacts"
        >
          <MaterialCommunityIcons name="account-multiple" size={24} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.iconButton} // Inbox (Blue)
          onPress={() => router.push('/main-home/inbox')}
          accessibilityLabel="Inbox"
        >
          <MaterialCommunityIcons name="message-text-outline" size={28} color="#fff" />
        </TouchableOpacity>
        {/* Changed "Open Scanner" to an icon button for consistency */}
        <TouchableOpacity
          style={[styles.iconButton, { backgroundColor: '#C34C4D' }]} // Scanner (Red)
          onPress={() => router.push('/guard/scan')}
          accessibilityLabel="Open Scanner"
        >
          <MaterialCommunityIcons name="qrcode-scan" size={24} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F4F4' },
  // --- MODIFIED STYLES ---
  headerBackground: { 
    backgroundColor: '#D32F2F', // This red is from your original unused styles
    paddingBottom: 16,
    // Removed height and position: 'absolute' to make it a normal flow element
  },
  title: { 
    color: '#fff', 
    fontSize: 24, // Made text slightly larger
    fontWeight: '700', 
    paddingTop: 50, // Added padding for status bar (adjust as needed)
    paddingHorizontal: 16, 
    marginBottom: 12,
  },
  searchWrap: { 
    paddingHorizontal: 16, // Matched title padding
  },
  searchInput: { 
    backgroundColor: '#fff', 
    padding: 12, // Slightly more padding
    borderRadius: 8,
    fontSize: 16, // Set font size
  },
  iconButton: {
    backgroundColor: '#1976D2', // Default blue color
    borderRadius: 40,
    width: 56, // Fixed width
    height: 56, // Fixed height
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    // Removed marginRight, parent View now uses 'gap'
  },
  // --- UNMODIFIED STYLES ---
  card: { 
    backgroundColor: '#fff', 
    borderRadius: 12, 
    padding: 12, 
    marginBottom: 12, 
    marginHorizontal: 6, 
    shadowColor: '#000', 
    shadowOpacity: 0.05, 
    shadowRadius: 4, 
    elevation: 2 
  },
  cardRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center' 
  },
  cardTitle: { 
    fontWeight: '700', 
    fontSize: 16 
  },
  cardMeta: { 
    color: '#666' 
  },
  // Removed unused scanButton and scanButtonText styles
});