import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Alert, Switch } from 'react-native';
import { apiFetch } from '../_lib/api';

const FeedbackView = ({ onClose }: { onClose?: () => void }) => {
  const [rating, setRating] = useState(5);
  const [comments, setComments] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [includeUserDetails, setIncludeUserDetails] = useState(true);

  const submit = async () => {
    setSubmitting(true);
    try {
      const payload: any = { rating: Number(rating), comments, include_user_details: !!includeUserDetails };
      // If the user chose to include details, attempt to fetch current user id
      // and attach a Philippine time stamp (plus UTC ISO time) to the payload.
      if (includeUserDetails) {
        try {
          // Primary: /api/user endpoint
          let userResp: any = null;
          try { userResp = await apiFetch('/api/user'); } catch (e) { /* fallback below */ }
          if (!userResp || (typeof userResp === 'object' && Object.keys(userResp).length === 0)) {
            // fallback to settings/profile which some backends expose
            try { userResp = await apiFetch('/api/settings/profile'); } catch (e) { /* ignore */ }
          }
          // Normalize user id extraction from several shapes
          const u = userResp?.data ?? userResp ?? null;
          const uid = u?.id || u?.user_id || u?.user?.id || u?.data?.id || null;
          if (uid) payload.user_id = uid;
        } catch (e) {
          // if fetching user failed, continue without user_id (don't block feedback)
          console.warn('FeedbackView: could not resolve current user id', e);
        }

        // Attach timestamps: UTC ISO plus PH-local formatted string.
        // Use a deterministic calculation (UTC + 8 hours) instead of
        // relying on Intl timeZone support which can be missing or
        // inconsistent on some React Native JS engines.
        try {
          const now = new Date();
          payload.sent_at_utc = now.toISOString();

          // Philippines local time requested as UTC + 8 hours and 10 minutes.
          // Compute PH time by adding 8 hours and 10 minutes (8:10) to UTC.
          const phOffsetMs = ((8 * 60) + 10) * 60 * 1000; // 8 hours 10 minutes in ms
          const phDate = new Date(now.getTime() + phOffsetMs);

          const pad = (n: number) => String(n).padStart(2, '0');
          const phHuman = `${phDate.getUTCFullYear()}-${pad(phDate.getUTCMonth() + 1)}-${pad(phDate.getUTCDate())} ${pad(phDate.getUTCHours())}:${pad(phDate.getUTCMinutes())}:${pad(phDate.getUTCSeconds())}`;

          payload.sent_at_ph = phHuman; // e.g. "2025-10-20 03:51:00"
          payload.sent_at_ph_iso = phDate.toISOString();
        } catch (e) {
          // best-effort, ignore failures
          payload.sent_at_utc = new Date().toISOString();
        }
      }

      const res = await apiFetch('/api/feedback', { method: 'POST', body: JSON.stringify(payload) });
      const data = res?.data ?? res ?? {};
      if (data && (data.success || data.id)) {
        Alert.alert('Thank you', 'Feedback submitted successfully');
        if (onClose) onClose();
      } else {
        Alert.alert('Failed', 'Failed to submit feedback');
      }
    } catch (e: any) {
      Alert.alert('Error', String(e?.message || e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ padding: 16, marginTop: 20, }}>
      <Text style={{ fontWeight: '700', fontSize: 18, marginBottom: 8 }}>Send Feedback</Text>
      <Text style={{ marginBottom: 6 }}>Rating</Text>
      <View style={{ flexDirection: 'row', marginBottom: 12, alignItems: 'center' }}>
        {[1,2,3,4,5].map((i) => (
          <TouchableOpacity key={i} onPress={() => setRating(i)} style={{ marginRight: 6 }}>
            <Text style={{ fontSize: 24, color: i <= rating ? '#FFD700' : '#ccc' }}>★</Text>
          </TouchableOpacity>
        ))}
        <Text style={{ marginLeft: 8, color: '#666' }}>({rating}/5)</Text>
      </View>
      <Text style={{ marginBottom: 6 }}>Comments</Text>
      <TextInput value={comments} onChangeText={setComments} multiline numberOfLines={4} style={{ borderWidth: 1, borderColor: '#ccc', padding: 8, marginBottom: 12, minHeight: 100 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
        <Switch value={includeUserDetails} onValueChange={setIncludeUserDetails} />
        <Text style={{ marginLeft: 8, color: '#333' }}>Include my details</Text>
      </View>
      <TouchableOpacity onPress={submit} disabled={submitting} style={{ backgroundColor: '#C34C4D', padding: 12, borderRadius: 8 }}>
        <Text style={{ color: 'white', textAlign: 'center' }}>{submitting ? 'Sending...' : 'Send Feedback'}</Text>
      </TouchableOpacity>
    </View>
  );
};

export default FeedbackView;
