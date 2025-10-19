import React, { useEffect, useState, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, KeyboardAvoidingView, Platform, Alert, Keyboard, SafeAreaView } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { apiFetch } from '../../_lib/api';

// Note: Ensure REACT_NATIVE uses compatible pusher-js package in Expo

const ChatScreen = () => {
  const params = useLocalSearchParams();
  const convId = params.id;
  const routeRecipientId = params.recipient_id ? Number(params.recipient_id) : null;
  // guard: if convId is missing or 'undefined' string, show message and avoid calling API
  const validConvId = convId && String(convId) !== 'undefined' ? convId : null;
  const [messages, setMessages] = useState<any[]>([]);
  const [conversation, setConversation] = useState<any | null>(null);
  // selectedRecipientId is authoritative: prefer the id passed from Contacts (routeRecipientId)
  const [selectedRecipientId, setSelectedRecipientId] = useState<number | null>(routeRecipientId);
  const [text, setText] = useState('');
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const flatRef = useRef<FlatList<any> | null>(null);
  const router = useRouter();

  const loadMessages = async () => {
    try {
      // use validConvId to avoid requests when convId is invalid/undefined
      const res = await apiFetch(`/api/conversations/${validConvId}?per_page=50`);
      const payload = res?.data?.data || res?.data || res;
      const msgs = payload.messages?.data || payload.messages || [];
      // Debug: if we got no messages, log the whole payload so we can inspect the response shape
      if (!msgs || msgs.length === 0) {
        try { console.log('[loadMessages] payload ->', payload); } catch (e) {}
      }
      setMessages(msgs);
      // save conversation object if present so we can know participants
      if (payload.conversation) {
        setConversation(payload.conversation);
        // If we don't have an explicit recipient from the route, infer from conversation users as a fallback
        if (!selectedRecipientId && payload.conversation.users && Array.isArray(payload.conversation.users)) {
          const other = payload.conversation.users.find((u: any) => Number(u.id) !== Number(currentUserId));
          if (other && other.id) setSelectedRecipientId(Number(other.id));
        }
      } else if (payload.data && payload.data.conversation) {
        setConversation(payload.data.conversation);
        if (!selectedRecipientId && payload.data.conversation.users && Array.isArray(payload.data.conversation.users)) {
          const other = payload.data.conversation.users.find((u: any) => Number(u.id) !== Number(currentUserId));
          if (other && other.id) setSelectedRecipientId(Number(other.id));
        }
      }
    } catch (err) {
      // If API returned HTML (e.g., redirect to login) the fetch helper throws with body/html
      console.error('failed to load messages', err);
      const e = err as any;
      // If unauthenticated, navigate to login (token missing/expired)
      if (e && e.status === 401) {
        // @ts-ignore
        Alert && Alert.alert && Alert.alert('Session expired', 'Please log in again');
        // router.push('/login'); // uncomment if your app has a login route
      }
    }
  };

  const loadCurrentUser = async () => {
    try {
      const res = await apiFetch('/api/user');
      const u = res?.data?.data || res?.data || res;
      // /api/user typically returns the user object directly
      const id = u?.id ?? (u?.data?.id ?? null);
      setCurrentUserId(id || null);
    } catch (e) {
      // ignore — user might be unauthenticated
    }
  };

  useEffect(() => {
    // Reload user and messages whenever the conversation id or route recipient changes
    if (!validConvId) {
      console.warn('Chat screen loaded without valid convId', convId);
      return;
    }

    let isActive = true;
    loadCurrentUser();
    // reset messages while loading a new conversation to avoid showing stale data
    setMessages([]);
    setConversation(null);
    // If a recipient id was passed via route, ensure selectedRecipientId reflects it
    if (routeRecipientId) setSelectedRecipientId(Number(routeRecipientId));

    const subscribe = async () => {
      await loadMessages();

      // pusher subscribe (dynamically require). If unavailable, fall back to polling.
      const pusherKey = process.env.PUSHER_APP_KEY;
      const pusherCluster = process.env.PUSHER_APP_CLUSTER;
      let pusher: any = null;
      let channel: any = null;

      if (pusherKey) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const PusherLib = require('pusher-js');
          pusher = new PusherLib(pusherKey, { cluster: pusherCluster });
          const channelName = `private-conversation.${validConvId}`;
          channel = pusher.subscribe(channelName);
          channel.bind('MessageSent', (data: any) => {
            const msg = data.message;
            setMessages((prev:any[]) => [...prev, msg]);
          });
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn('pusher-js not available or failed to initialize, falling back to polling', err);
        }
      }

      // Polling fallback
      const iv = setInterval(() => { if (isActive) loadMessages(); }, 5000);

      // cleanup for this subscription
      return () => {
        try {
          if (channel) { channel.unbind(); }
          if (pusher) { pusher.unsubscribe(`private-conversation.${validConvId}`); pusher.disconnect(); }
        } catch (e) {}
        clearInterval(iv);
      };
    };

    let cleanup: any = null;
    subscribe().then((c) => { cleanup = c; }).catch((e) => console.warn('subscribe failed', e));

    return () => {
      isActive = false;
      if (cleanup && typeof cleanup === 'function') cleanup();
    };
  }, [validConvId, routeRecipientId]);

  // Auto-scroll to bottom when keyboard shows or messages change
  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => {
      try {
        flatRef.current && (flatRef.current as any).scrollToOffset({ offset: 999999, animated: true });
      } catch (e) {}
    });
    return () => { showSub.remove(); };
  }, []);

  const sendMessage = async () => {
    if (!text.trim()) return;
    try {
      // try to include explicit recipient_id when available (the other participant picked from contacts)
      // Use the authoritative selectedRecipientId (prefers the contact's user id passed via route)
      const recipientId = selectedRecipientId;

      // ensure we don't send when recipient_id is null
      if (!recipientId) {
        // debug: show which conversation and recipient we are missing
        // @ts-ignore
        Alert && Alert.alert && Alert.alert('Missing recipient', 'Cannot send message: recipient not determined for this conversation');
        return;
      }

      const payload: any = { body: text, recipient_id: recipientId };

      await apiFetch(`/api/conversations/${validConvId}/message`, { method: 'POST', body: JSON.stringify(payload) });
  // Optimistically append the message so user sees it immediately
  const now = new Date().toISOString();
  const optimistic = { id: `temp-${now}`, conversation_id: validConvId, sender_id: currentUserId, sender: { id: currentUserId }, recipient_id: recipientId, body: text, created_at: now };
  setMessages((prev:any[]) => [...prev, optimistic]);
  setText('');
      // the new message will arrive via websocket or poll
    } catch (e) {
      console.error('failed to send message', e);
    }
  };

  // determine recipient display info for header (prefer selectedRecipientId which comes from the selected contact's user_id)
  const getRecipientInfo = () => {
    if (selectedRecipientId) {
      const byId = conversation?.users?.find((u: any) => Number(u.id) === Number(selectedRecipientId));
      return byId ? (byId.name || byId.email || String(byId.id)) : `User ${selectedRecipientId}`;
    }
    if (conversation && Array.isArray(conversation.users)) {
      const other = conversation.users.find((u: any) => Number(u.id) !== Number(currentUserId));
      if (other) return other.name || other.email || String(other.id);
    }
    return 'Unknown recipient';
  };

  return (
    <KeyboardAvoidingView behavior={'padding'} keyboardVerticalOffset={Platform.OS === 'android' ? 80 : 0} style={{ flex: 1 }}>
      <View style={{ flex: 1, backgroundColor: '#F5F5F5' }}>
        <View style={{ padding: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#eee' }}>
          <Text style={{ fontWeight: '700' }}>Conversation with</Text>
          <Text style={{ color: '#333' }}>{getRecipientInfo()}</Text>
        </View>
        {messages.length === 0 ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
              <Text style={{ fontSize: 16, marginBottom: 12 }}>No messages yet in this conversation.</Text>
              <Text style={{ color: '#666', marginBottom: 16 }}>Open your Inbox or Contacts to start a conversation.</Text>
              <View style={{ flexDirection: 'row' }}>
                <TouchableOpacity onPress={() => router.push('/main-home/inbox')} style={{ padding: 10, backgroundColor: '#C34C4D', borderRadius: 8, marginRight: 8 }}>
                  <Text style={{ color: 'white' }}>Inbox</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => router.push('/main-home/contact')} style={{ padding: 10, backgroundColor: '#388e3c', borderRadius: 8 }}>
                  <Text style={{ color: 'white' }}>Contacts</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <FlatList
              ref={flatRef}
              contentContainerStyle={{ paddingBottom: 120 }}
              data={messages}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => { try { flatRef.current && (flatRef.current as any).scrollToOffset({ offset: 999999, animated: true }); } catch (e) {} }}
              keyExtractor={(item) => String(item.id)}
              renderItem={({ item }) => {
                const senderId = item.sender?.id ?? item.sender_id ?? null;
                const isMe = currentUserId && senderId && Number(senderId) === Number(currentUserId);
                return (
                  <View style={{ padding: 8, margin: 6, borderRadius: 8, alignSelf: isMe ? 'flex-end' : 'flex-start', maxWidth: '80%' }}>
                    <Text style={{ fontSize: 12, color: '#666' }}>{item.sender?.name || item.sender?.email || 'User'}</Text>
                    <View style={{ marginTop: 6, backgroundColor: isMe ? '#C34C4D' : '#fff', padding: 8, borderRadius: 6 }}>
                      <Text style={{ color: isMe ? '#fff' : '#000' }}>{item.body}</Text>
                    </View>
                    <Text style={{ fontSize: 10, color: '#999', marginTop: 6 }}>{new Date(item.created_at).toLocaleString()}</Text>
                  </View>
                );
              }}
            />
          )}

        <View style={{ flexDirection: 'row', padding: 8, backgroundColor: '#fff', alignItems: 'center' }}>
          <TextInput value={text} onChangeText={setText} placeholder="Write a message" style={{ flex: 1, padding: 8, borderWidth: 1, borderColor: '#eee', borderRadius: 8 }} onFocus={() => { try { flatRef.current && (flatRef.current as any).scrollToOffset({ offset: 999999, animated: true }); } catch (e) {} }} />
          <TouchableOpacity onPress={sendMessage} style={{ padding: 10, backgroundColor: '#C34C4D', marginLeft: 8, borderRadius: 6 }}>
            <Text style={{ color: 'white' }}>Send</Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
};

export default ChatScreen;
