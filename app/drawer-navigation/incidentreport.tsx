import React, { useState, useRef } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  Switch,
  View,
} from 'react-native';
import { ChevronLeft } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { apiFetch } from '../_lib/api';
import HomeHeader from '../../components/HomeHeader';

export default function IncidentReport() {
  const router = useRouter();
  const [form, setForm] = useState({
    title: '',
    description: '',
    location: '',
    priority: 'medium',
  });
  const [involvesOther, setInvolvesOther] = useState(false);
  const [reportedPlate, setReportedPlate] = useState('');
  const [plateSuggestions, setPlateSuggestions] = useState<any[]>([]);
  const [selectedReportedUserId, setSelectedReportedUserId] = useState<number | null>(null);
  const searchTimeout = useRef<any>(null);
  const [loading, setLoading] = useState(false);

  const handleInputChange = (field: string, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handlePlateChange = (value: string) => {
    setReportedPlate(value);
    setSelectedReportedUserId(null);
    // debounce search to avoid hammering API
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    if (!value || value.length < 2) {
      setPlateSuggestions([]);
      return;
    }
    searchTimeout.current = setTimeout(async () => {
      try {
        const res = await apiFetch(`/api/vehicles/search?query=${encodeURIComponent(value)}`);
        // API returns array of vehicle objects
        setPlateSuggestions(res?.data ?? res ?? []);
      } catch (e) {
        console.warn('Plate search failed', e);
      }
    }, 300);
  };

  const handleSubmit = async () => {
    if (!form.title.trim() || !form.description.trim()) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    setLoading(true);
    try {
      // If reporting another user's vehicle and user id is not selected, try to validate the plate first
      if (involvesOther && reportedPlate) {
        try {
          const lookup = await apiFetch(`/api/vehicles/lookup-by-plate/${encodeURIComponent(reportedPlate)}`);
          const vehicle = lookup?.data;
          if (!vehicle) {
            setLoading(false);
            Alert.alert('Plate not found', 'The provided plate number could not be found. Please check the number or select from suggestions.');
            return;
          }
          if (!vehicle.user || !vehicle.user.id) {
            setLoading(false);
            Alert.alert('No user linked', 'This plate number exists but has no linked user. Please contact support.');
            return;
          }
          // set the reported user id so the server receives it
          setSelectedReportedUserId(vehicle.user.id);
        } catch (e) {
          // if lookup fails, proceed — server will perform validation and return an error
          console.warn('Plate lookup failed', e);
        }
      }

      await apiFetch('/api/incidents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          location: form.location,
          priority: form.priority,
          status: 'reported',
          // include reported user id when the report involves another user
          reported_user_id: selectedReportedUserId || null,
          reported_plate: involvesOther ? (reportedPlate || null) : null,
        }),
      });

      Alert.alert(
        'Success',
        'Incident report submitted successfully. Our team will review it shortly.',
        [
          {
            text: 'OK',
            onPress: () => router.back(),
          },
        ]
      );
    } catch (error: any) {
      console.error('Failed to submit incident report:', error);
      // If server returns validation-like errors (422), surface a clear message
      if (error?.status === 422) {
        const msg = (error?.body && typeof error.body === 'object' && error.body.message) ? error.body.message : 'Validation error';
        let details = '';
        if (error?.body?.data) {
          // data may contain field errors
          if (typeof error.body.data === 'object') {
            details = Object.values(error.body.data).flat().join('\n');
          } else {
            details = String(error.body.data);
          }
        }
        Alert.alert(msg, details || 'Please check the input and try again.');
      } else {
        Alert.alert('Error', error?.body?.message || 'Failed to submit incident report. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <HomeHeader title="Report Incident" />

        {/* Form */}
        <View style={styles.formContainer}>
          <Text style={styles.subtitle}>
            Help us maintain a safe environment by reporting any incidents
          </Text>

          {/* Title */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Incident Title *</Text>
            <TextInput
              style={styles.input}
              placeholder="Brief title of the incident"
              value={form.title}
              onChangeText={(value) => handleInputChange('title', value)}
            />
          </View>

          {/* Location */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Location</Text>
            <TextInput
              style={styles.input}
              placeholder="Where did this incident occur?"
              value={form.location}
              onChangeText={(value) => handleInputChange('location', value)}
            />
          </View>

          {/* Priority */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Priority Level</Text>
            <View style={styles.priorityContainer}>
              {['low', 'medium', 'high'].map((priority) => (
                <TouchableOpacity
                  key={priority}
                  style={[
                    styles.priorityButton,
                    form.priority === priority && styles.priorityButtonActive,
                  ]}
                  onPress={() => handleInputChange('priority', priority)}
                >
                  <Text
                    style={[
                      styles.priorityText,
                      form.priority === priority && styles.priorityTextActive,
                    ]}
                  >
                    {priority.charAt(0).toUpperCase() + priority.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Description */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Description *</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Provide detailed information about the incident..."
              value={form.description}
              onChangeText={(value) => handleInputChange('description', value)}
              multiline
              numberOfLines={6}
              textAlignVertical="top"
            />
          </View>

          {/* Involves another user */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Involves another user?</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Switch value={involvesOther} onValueChange={setInvolvesOther} />
              <Text style={{ marginLeft: 8 }}>{involvesOther ? 'Yes' : 'No'}</Text>
            </View>
          </View>

          {/* Reported plate (with suggestions) */}
          {involvesOther ? (
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Reported Plate Number</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter plate number"
                value={reportedPlate}
                onChangeText={handlePlateChange}
                autoCapitalize="characters"
              />
              {plateSuggestions.length > 0 ? (
                <View style={{ marginTop: 8, backgroundColor: '#fff', borderRadius: 8, borderWidth: 1, borderColor: '#eee' }}>
                  {plateSuggestions.slice(0, 6).map((v:any) => (
                    <TouchableOpacity key={v.id} style={{ padding: 10 }} onPress={() => { setReportedPlate(v.plate_number || ''); setSelectedReportedUserId(v.user?.id || v.user_id || v.owner_id || null); setPlateSuggestions([]); }}>
                      <Text style={{ fontWeight: '600' }}>{v.plate_number || v.plate}</Text>
                      {v.user?.name ? (
                        <Text style={{ color: '#2a6ef2', fontSize: 12 }}>Reported user: {v.user.name}</Text>
                      ) : (
                        <Text style={{ color: '#666', fontSize: 12 }}>{(v.owner_name || v.user_name || v.owner) || ''}</Text>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Submit Button */}
          <TouchableOpacity
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={loading}
          >
            <Text style={styles.submitButtonText}>
              {loading ? 'Submitting...' : 'Submit Report'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  scrollContainer: {
    flexGrow: 1,
  },
  header: {
    backgroundColor: '#C34C4D',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    paddingTop: 50,
  },
  headerRow: {
    backgroundColor: '#C34C4D',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    paddingTop: 50,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
    marginLeft: 12,
  },
  formContainer: {
    padding: 20,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 24,
    lineHeight: 22,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#f9f9f9',
  },
  textArea: {
    height: 120,
    paddingTop: 12,
  },
  priorityContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  priorityButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    backgroundColor: '#f9f9f9',
    alignItems: 'center',
  },
  priorityButtonActive: {
    backgroundColor: '#C34C4D',
    borderColor: '#C34C4D',
  },
  priorityText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  priorityTextActive: {
    color: '#fff',
  },
  submitButton: {
    backgroundColor: '#C34C4D',
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
  },
  submitButtonDisabled: {
    backgroundColor: '#ccc',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
});