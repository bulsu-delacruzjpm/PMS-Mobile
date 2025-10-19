import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, TextInput, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { apiFetch } from '../_lib/api';

export default function Settings() {
  const router = useRouter();
  const [showChange, setShowChange] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const openChange = () => setShowChange(true);
  const cancelChange = () => {
    setShowChange(false);
    setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      Alert.alert('Validation', 'Please fill all password fields');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Validation', 'New password and confirmation do not match');
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/api/settings/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword, new_password_confirmation: confirmPassword }),
      });
      Alert.alert('Success', 'Password updated successfully');
      cancelChange();
    } catch (err:any) {
      if (err?.status === 422) {
        const msg = err.body?.message || 'Validation error';
        Alert.alert('Error', msg);
      } else {
        Alert.alert('Error', err?.body?.message || 'Failed to update password');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete account',
      'Are you sure you want to permanently delete your account? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: confirmDeleteAccount }
      ]
    );
  };

  const confirmDeleteAccount = async () => {
    setLoading(true);
    try {
      await apiFetch('/api/account/delete', { method: 'DELETE' });
      // Clear local auth and navigate to login
      try { await AsyncStorage.removeItem('auth_token'); } catch (e) { /* ignore */ }
      Alert.alert('Account deleted', 'Your account has been deleted.');
      router.push('/login');
    } catch (err:any) {
      Alert.alert('Error', err?.body?.message || 'Failed to delete account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <ChevronLeft size={28} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
      </View>

      {/* Option: Change Password */}
      {!showChange ? (
        <TouchableOpacity style={styles.option} onPress={openChange}>
          <Text style={styles.optionText}>Change Password</Text>
          <ChevronRight size={20} color="#000" />
        </TouchableOpacity>
      ) : (
        <View style={{ padding: 16 }}>
          <Text style={{ marginBottom: 8, fontWeight: '600' }}>Change Password</Text>
          <TextInput secureTextEntry placeholder="Current password" style={styles.input} value={currentPassword} onChangeText={setCurrentPassword} />
          <TextInput secureTextEntry placeholder="New password" style={styles.input} value={newPassword} onChangeText={setNewPassword} />
          <TextInput secureTextEntry placeholder="Confirm new password" style={styles.input} value={confirmPassword} onChangeText={setConfirmPassword} />
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
            <TouchableOpacity style={[styles.actionButton, { backgroundColor: '#C34C4D' }]} onPress={handleChangePassword} disabled={loading}>
              <Text style={{ color: '#fff' }}>{loading ? 'Saving...' : 'Save'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionButton, { backgroundColor: '#ccc' }]} onPress={cancelChange} disabled={loading}>
              <Text>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Option: Privacy Policy */}
      <TouchableOpacity style={styles.option} onPress={() => router.push('/drawer-navigation/privacy-policy')}>
        <Text style={styles.optionText}>Privacy Policy</Text>
        <ChevronRight size={20} color="#000" />
      </TouchableOpacity>

      {/* Option: Delete Account */}
      <TouchableOpacity style={styles.option} onPress={handleDeleteAccount}>
        <Text style={[styles.optionText, { color: '#C34C4D' }]}>Delete Account</Text>
        <ChevronRight size={20} color="#000" />
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#fff',
    paddingBottom: 20,
  },
  header: {
    backgroundColor: '#C34C4D',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
    marginLeft: 12,
  },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  optionText: {
    fontSize: 16,
    color: '#000',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fff',
    marginBottom: 8,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
});