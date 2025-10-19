import React from 'react';
import { View } from 'react-native';
import FeedbackView from '../../app/components/FeedbackView';

export default function FeedbackViewPage() {
  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <FeedbackView />
    </View>
  );
}
