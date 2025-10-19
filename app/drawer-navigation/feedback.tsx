import Checkbox from 'expo-checkbox';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import HomeHeader from '../../components/HomeHeader';
import { useRouter } from 'expo-router';
import { apiFetch } from '../_lib/api';

export default function FeedbackForm() {
  const router = useRouter();
  const [form, setForm] = useState({
    fullName: '',
    department: '',
    additionalFeedback: '',
  });
  const [rating, setRating] = useState(3);
  const [acceptedPolicy, setAcceptedPolicy] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleInputChange = (field: string, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    if (!form.fullName.trim() || !acceptedPolicy) {
      Alert.alert('Error', 'Please fill in required fields and accept the privacy policy');
      return;
    }

    setLoading(true);
    try {
      await apiFetch('/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          full_name: form.fullName,
          department: form.department,
          rating: rating,
          additional_feedback: form.additionalFeedback,
        }),
      });

      Alert.alert(
        'Success',
        'Thank you for your feedback! We appreciate your input.',
        [
          {
            text: 'OK',
            onPress: () => router.back(),
          },
        ]
      );
    } catch (error: any) {
      console.error('Failed to submit feedback:', error);
      Alert.alert(
        'Error',
        error?.body?.message || 'Failed to submit feedback. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Header */}
          <HomeHeader title="Feedback" />

      {/* Full Name */}
      <Text style={styles.label}>Full Name *</Text>
      <TextInput 
        style={styles.input} 
        placeholder="Enter your full name" 
        value={form.fullName}
        onChangeText={(value) => handleInputChange('fullName', value)}
      />

      {/* Department */}
      <Text style={styles.label}>Department</Text>
      <TextInput 
        style={styles.input} 
        placeholder="Enter your department" 
        value={form.department}
        onChangeText={(value) => handleInputChange('department', value)}
      />

      {/* Service Rating */}
      <Text style={styles.label}>Your service rating</Text>
      <View style={styles.starRow}>
        {[1, 2, 3, 4, 5].map((i) => (
          <TouchableOpacity key={i} onPress={() => setRating(i)}>
            <Text style={[styles.star, i <= rating && styles.starFilled]}>★</Text>
          </TouchableOpacity>
        ))}
        <Text style={styles.ratingText}>({rating}/5)</Text>
      </View>

      {/* Additional Feedback */}
      <Text style={styles.label}>Additional Feedback</Text>
      <TextInput
        style={[styles.input, styles.textArea]}
        multiline
        numberOfLines={4}
        placeholder="If you have any additional feedback, please type it in here..."
        value={form.additionalFeedback}
        onChangeText={(value) => handleInputChange('additionalFeedback', value)}
      />

      {/* Privacy Policy Checkbox */}
      <View style={styles.checkboxContainer}>
        <Checkbox value={acceptedPolicy} onValueChange={setAcceptedPolicy} />
        <Text style={styles.checkboxLabel}>I have read and accept the Privacy Policy. *</Text>
      </View>

      {/* Submit Button */}
      <TouchableOpacity 
        style={[styles.submitButton, loading && styles.submitButtonDisabled]} 
        onPress={handleSubmit}
        disabled={loading}
      >
        <Text style={styles.submitText}>
          {loading ? 'Submitting...' : 'Submit'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginLeft: 12,
  },
  label: {
    fontSize: 16,
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 6,
    padding: 10,
    fontSize: 16,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  starRow: {
    flexDirection: 'row',
    marginVertical: 10,
  },
  star: {
    fontSize: 28,
    color: '#ccc',
    marginRight: 6,
  },
  starFilled: {
    color: '#FFD700',
  },
  ratingText: {
    marginLeft: 8,
    fontSize: 16,
    color: '#666',
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  checkboxLabel: {
    marginLeft: 8,
    fontSize: 14,
  },
  submitButton: {
    backgroundColor: '#C34C4D',
    paddingVertical: 12,
    borderRadius: 6,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#ccc',
  },
  submitText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});