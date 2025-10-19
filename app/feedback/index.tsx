import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import FeedbackView from '../components/FeedbackView';
import { useRouter } from 'expo-router';

export default function FeedbackPage() {
  const router = useRouter();
  return (
    <View style={{ flex: 1 }}>
      <View style={{ backgroundColor: '#D32F2F', height: 120 }} />
      <FeedbackView onClose={() => router.back()} />
    </View>
  );
}
