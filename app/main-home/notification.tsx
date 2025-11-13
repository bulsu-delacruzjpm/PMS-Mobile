import { Bell } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, View, TouchableOpacity, ActivityIndicator, Alert, Modal, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { apiFetch } from '../_lib/api';
import { useRouter } from 'expo-router';

export default function Notification() {
  const [items, setItems] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const router = useRouter();

  async function load() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/notifications');
      const data = res?.data || res;
      setItems(data || []);
    } catch (e) {
      console.warn('Failed to load notifications', e);
    }
    setLoading(false);
  }

  React.useEffect(() => {
    load();
    const id = setInterval(load, 30_000); // poll every 30s
    return () => clearInterval(id);
  }, []);

  const markRead = async (id:number) => {
    try {
      await apiFetch(`/api/notifications/${id}/mark-read`, { method: 'POST' });
      setItems(prev => prev.map(it => it.id === id ? { ...it, read: true } : it));
    } catch (e) {
      Alert.alert('Error', 'Failed to mark read');
    }
  };

  const handlePress = async (n: any) => {
    // mark notification read locally and on server
    markRead(n.id).catch(() => {});

    // If this is an incident_reported notification, open the incident modal immediately.
    if ((n.data && n.data.type === 'incident_reported') || n.type === 'incident_reported' || (n.payload && n.payload.type === 'incident_reported')) {
      const payload = (n.data && typeof n.data === 'object') ? n.data : (n.payload && typeof n.payload === 'object') ? n.payload : {};
      setModalPayload({ id: n.id, incidentId: payload.incident_id, message: payload.message, reportCount: payload.report_count, adminUserId: payload.admin_user_id, raw: n });
      setModalVisible(true);
      return;
    }

    // If notification payload contains layout and slot info, navigate to layout and highlight
    try {
      const payload = (n.data && typeof n.data === 'object') ? n.data : (n.payload && typeof n.payload === 'object') ? n.payload : (n.meta && typeof n.meta === 'object') ? n.meta : {};
      const layoutId = payload.layout_id || payload.parking_layout_id || n.parking_layout_id || n.layout_id;
      const slotId = payload.slot_id || payload.parking_slot_id || n.parking_slot_id || n.slot_id;
      if (layoutId) {
        // use object form so expo-router matches the dynamic route reliably
        const params: any = { id: String(layoutId) };
        if (slotId) params.highlightSlotId = String(slotId);
        router.push({ pathname: '/available_parking/[id]', params } as any);
        return;
      }

      // If notification includes a link that might contain layout/slot info, try to parse it
      if (n.link && typeof n.link === 'string') {
        // support links like '/available-parking/3' or '/available-parking/3?highlightSlotId=7'
        try {
          const u = new URL(n.link, 'https://bulsupms.com'); // base allows relative paths
          const parts = u.pathname.split('/').filter(Boolean);
          // accept both hyphen and underscore route forms
          if ((parts[0] === 'available-parking' || parts[0] === 'available_parking') && parts[1]) {
            const lid = parts[1];
            const q = u.searchParams.get('highlightSlotId') || u.searchParams.get('slotId') || '';
            const params: any = { id: String(lid) };
            if (q) params.highlightSlotId = String(q);
            router.push({ pathname: '/available_parking/[id]', params } as any);
            return;
          }
        } catch (e) {
          // ignore parse errors
        }
      }

      // Fallback: ask backend for current user's active assignment and navigate there
      try {
        const resp = await apiFetch('/api/parking-assignments/active');
        // backend returns { message, data: assignment } or just assignment
        const a = resp?.data || resp;
          if (a) {
          // accommodate multiple naming conventions
          const ps = a.parkingSlot || a.parking_slot || a.parking_slot || a.parking_slot_data || (a.data && (a.data.parkingSlot || a.data.parking_slot));
          const lid = (ps && (ps.layout_id || ps.layoutId)) || a.layout_id || a.parking_layout_id || (ps && ps.layout) || null;
          const sid = a.parking_slot_id || a.slot_id || (ps && (ps.id || ps.slot_id)) || a.id || (a.parkingSlot && a.parkingSlot.id) || null;
          if (lid) {
            const params: any = { id: String(lid) };
            if (sid) params.highlightSlotId = String(sid);
            router.push({ pathname: '/available_parking/[id]', params } as any);
            return;
          }
        }
      } catch (e) {
        console.warn('Failed to fetch active assignment for notification fallback', e);
      }
    } catch (err) {
      console.warn('Failed to handle notification press navigation', err);
    }

    // Otherwise just show an alert with message
    Alert.alert(n.type || 'Notification', n.message || JSON.stringify(n));
  };

  const [modalVisible, setModalVisible] = React.useState(false);
  const [modalPayload, setModalPayload] = React.useState<any>(null);

  const openChatWithAdmin = async (adminUserId?: number) => {
    try {
      // Create or open a conversation with the admin
      const body = { user_ids: [adminUserId] };
      const res = await apiFetch('/api/conversations', { method: 'POST', body: JSON.stringify(body) });
      const conv = res?.data || res;
      if (conv && conv.id) {
        setModalVisible(false);
        // navigate to conversation screen
        router.push({ pathname: `/main-home/chat/${conv.id}` } as any);
      } else if (conv && conv.data && conv.data.id) {
        setModalVisible(false);
        router.push({ pathname: `/main-home/chat/${conv.data.id}` } as any);
      }
    } catch (e) {
      console.error('Failed to start chat with admin', e);
      Alert.alert('Error', 'Failed to open chat with admin');
    }
  };

  if (loading) return <View style={{flex:1,justifyContent:'center',alignItems:'center'}}><ActivityIndicator size="large" /></View>;

  return (
    <View style={styles.wrapper}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Notifications</Text>
      </View>

      {/* Notifications List */}
      <ScrollView contentContainerStyle={styles.content}>
        {items.map((n: any) => {
          // Normalize payload / message
          let payload =
            n.data && typeof n.data === 'object'
              ? n.data
              : n.payload && typeof n.payload === 'object'
              ? n.payload
              : {};
          const rawMessage = n.message || (payload && payload.message) || '';
          let displayMessage = rawMessage;
          if (
            (n.type === 'parking_assigned' || payload.type === 'parking_assigned') &&
            (payload.parking_slot_id || payload.slot_id)
          ) {
            const sid = payload.parking_slot_id || payload.slot_id;
            displayMessage = `Assigned parking slot ${sid}`;
          }

          const iconName =
            n.type === 'parking_assigned' || payload.type === 'parking_assigned'
              ? 'car'
              : 'bell-outline';

          return (
            <TouchableOpacity
              key={n.id}
              onPress={() => handlePress(n)}
              accessibilityRole="button"
              accessibilityLabel={`${n.type || 'Notification'}: ${displayMessage}`}
              style={[styles.card, n.read ? { opacity: 0.6 } : {}]}
            >
              <View style={styles.cardHeader}>
                <MaterialCommunityIcons
                  name={iconName as any}
                  size={22}
                  color={n.type === 'parking_assigned' ? '#047857' : '#D32F2F'}
                />
                <View style={styles.cardText}>
                  <Text style={styles.cardTitle}>
                    {n.title ||
                      displayMessage ||
                      (n.type
                        ? String(n.type).replace(/_/g, ' ').toUpperCase()
                        : 'Notice')}
                  </Text>
                  <Text style={styles.cardTimestamp}>
                    {new Date(n.created_at).toLocaleString()}
                  </Text>
                </View>
              </View>
              {displayMessage ? (
                <Text style={styles.cardMessage}>{displayMessage}</Text>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Incident modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={{ fontSize: 18, fontWeight: '700' }}>Incident Report</Text>
            <Text style={{ marginTop: 8 }}>
              {modalPayload?.message || 'You were mentioned in an incident.'}
            </Text>
            <Text style={{ marginTop: 8, color: '#666' }}>
              Reports mentioning you: {modalPayload?.reportCount ?? 'N/A'}
            </Text>
            <View style={styles.modalActions}>
              <Pressable onPress={() => setModalVisible(false)} style={{ padding: 8 }}>
                <Text>Close</Text>
              </Pressable>
              <Pressable
                onPress={() => openChatWithAdmin(modalPayload?.adminUserId)}
                style={{ padding: 8 }}
              >
                <Text style={{ color: '#D32F2F' }}>Chat with Admin</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setModalVisible(false);
                  router.push({
                    pathname: '/available_parking/[id]',
                    params: { id: String(modalPayload?.incidentId) },
                  } as any);
                }}
                style={{ padding: 8 }}
              >
                <Text>View Report</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function NotificationCard({
  icon,
  title,
  timestamp,
  message,
}: {
  icon: React.ReactNode;
  title: string;
  timestamp: string;
  message: string;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        {icon}
        <View style={styles.cardText}>
          <Text style={styles.cardTitle}>{title}</Text>
          <Text style={styles.cardTimestamp}>{timestamp}</Text>
        </View>
      </View>
      <Text style={styles.cardMessage}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  header: {
    backgroundColor: '#D32F2F',
    height: 140,
    justifyContent: 'flex-end',
    paddingBottom: 20,
    paddingHorizontal: 20,
    shadowColor: '#000',
    
  },
  headerTitle: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  content: {
    padding: 20,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 18,
    marginBottom: 16,
    shadowColor: '#C34C4D',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardText: {
    marginLeft: 12,
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#C34C4D',
  },
  cardTimestamp: {
    fontSize: 12,
    color: '#888',
    marginTop: 2,
  },
  cardMessage: {
    fontSize: 14,
    color: '#444',
    marginTop: 6,
    lineHeight: 20,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  modalBox: {
    width: '90%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 16,
    gap: 8,
  },
});