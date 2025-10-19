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
    <View style={{ flex: 1, padding: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <Text style={{ fontSize: 20, fontWeight: '700' }}>Conversations</Text>
        <TouchableOpacity onPress={() => router.push('/contacts')} style={{ padding: 8 }}>
          <Text style={{ color: '#1976D2' }}>Contacts</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        data={conversations}
        keyExtractor={(i) => String(i.id)}
        renderItem={({ item }) => (
          <TouchableOpacity onPress={() => openConv(item)} style={{ padding: 12, backgroundColor: '#fff', marginBottom: 8, borderRadius: 8 }}>
            <Text style={{ fontWeight: '600' }}>{getOtherName(item) || `Conversation #${item.id}`}</Text>
            <Text style={{ color: '#666', fontSize: 12 }}>{item.messages_count || 0} messages • Last {item.last_message_at || ''}</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
};

export default Inbox;
