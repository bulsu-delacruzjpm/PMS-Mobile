import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, FlatList } from 'react-native';
import { apiFetch } from '../_lib/api';
import { useRouter } from 'expo-router';

const Inbox = () => {
  const [conversations, setConversations] = useState<any[]>([]);
  const router = useRouter();

  const load = async () => {
    try {
      // request more items so inbox shows all recent conversations
      const res = await apiFetch('/api/conversations?per_page=200');
      const payload = res?.data?.data || res?.data || res;
      const items = payload.data || payload || [];
      setConversations(items);
    } catch (e) {
      console.error('failed to load conversations', e);
    }
  };

  useEffect(() => { load(); }, []);

  const openConv = (conv: any) => {
    // If backend returns recipient info, include it; otherwise open the conversation normally
    const other = (conv.users || []).find((u: any) => u.id !== undefined && String(u.id) !== String(conv.current_user_id));
    if (other && other.id) router.push(`/main-home/chat/${conv.id}?recipient_id=${other.id}`);
    else router.push(`/main-home/chat/${conv.id}`);
  };

  const getOtherName = (conv: any) => {
    if (!conv) return null;
    // try conversation title first (explicit)
    if (conv.title && String(conv.title).trim() !== '') return String(conv.title);

    const users = conv.users || [];
    const other = users.find((u: any) => u && u.id !== undefined && String(u.id) !== String(conv.current_user_id));
    const candidate = other || users[0];
    if (!candidate) return null;

    // Prefer common name fields in order
    if (candidate.full_name) return candidate.full_name;
    if (candidate.name) return candidate.name;
    if (candidate.display_name) return candidate.display_name;
    if (candidate.first_name || candidate.last_name) return `${candidate.first_name || ''}${candidate.first_name && candidate.last_name ? ' ' : ''}${candidate.last_name || ''}`.trim();
    if (candidate.firstname || candidate.lastname) return `${candidate.firstname || ''}${candidate.firstname && candidate.lastname ? ' ' : ''}${candidate.lastname || ''}`.trim();
    if (candidate.email) return candidate.email;

    return null;
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#F5F7FA' }}>
      {/* Red Header with Inbox text at bottom */}
      <View
        style={{
          backgroundColor: '#D32F2F',
          height: 140,
          paddingBottom: 12,
          alignItems: 'center',
          justifyContent: 'flex-end',
          elevation: 4,
        }}
      >
        <Text style={{ fontSize: 26, fontWeight: '700', color: '#fff' }}>Inbox</Text>
      </View>

      {/* Inbox List */}
      <View style={{ flex: 1, padding: 16 }}>
        <FlatList
          data={conversations}
          keyExtractor={(i) => String(i.id)}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => openConv(item)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                padding: 16,
                backgroundColor: '#FFFFFF',
                marginBottom: 12,
                borderRadius: 12,
                shadowColor: '#C34C4D',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.08,
                shadowRadius: 4,
                elevation: 2,
              }}
            >
              {/* Profile Icon Holder */}
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  backgroundColor: '#FEE2E2',
                  justifyContent: 'center',
                  alignItems: 'center',
                  marginRight: 12,
                }}
              >
                <Text style={{ fontWeight: '700', fontSize: 18, color: '#C34C4D' }}>
                  {(getOtherName(item)?.charAt(0)?.toUpperCase()) || '#'}
                </Text>
              </View>

              {/* Text Content */}
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '600', fontSize: 16, color: '#C34C4D' }}>
                  {getOtherName(item) || `Conversation #${item.id}`}
                </Text>
                <Text style={{ color: '#888', fontSize: 13, marginTop: 4 }}>
                  {item.messages_count || 0} messages • Last {item.last_message_at || ''}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        />
      </View>
    </View>
  );
};

export default Inbox;
