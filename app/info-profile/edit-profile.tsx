import {
    Image,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    ActivityIndicator,
    Alert,
} from 'react-native';
import React from 'react';
import { apiFetch } from '../_lib/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { useRouter } from 'expo-router';

const EditProfile = () => {
  const router = useRouter();
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  // Form state
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [fullName, setFullName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [studentNo, setStudentNo] = React.useState('');
  const [contact, setContact] = React.useState('');
  const [department, setDepartment] = React.useState('');
  const [vehicleType, setVehicleType] = React.useState('');
  const [plateNo, setPlateNo] = React.useState('');

  React.useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const res = await apiFetch('/api/settings/profile');
        if (!mounted) return;
        const payload = res?.data ?? res;
        const userObj = payload?.user ? payload.user : payload;
        const ud = userObj?.userDetail || userObj?.user_detail || userObj?.user_details || userObj?.userDetails || {};

  // Populate name fields from multiple possible shapes
  const inferredFirst = ud?.firstname || ud?.first_name || payload?.first_name || userObj?.name?.split?.(' ')?.[0] || payload?.name?.split?.(' ')?.[0] || '';
  const inferredLast = ud?.lastname || ud?.last_name || payload?.last_name || (userObj?.name ? userObj.name.split(' ').slice(1).join(' ') : '') || (payload?.name ? payload.name.split(' ').slice(1).join(' ') : '') || '';
  const inferredFull = payload?.name || userObj?.name || `${inferredFirst} ${inferredLast}`.trim();

  setFirstName(inferredFirst);
  setLastName(inferredLast);
  setFullName(inferredFull || '');
        setStudentNo(ud?.student_no || ud?.id_number || '');
          setContact(ud?.contact_number || userObj?.contact_number || '');
          setEmail(userObj?.email || payload?.email || '');
        setDepartment(ud?.department || '');
        const vehicle = userObj?.vehicles?.[0] || userObj?.vehicles || [];
        setVehicleType(vehicle?.vehicle_type || ud?.vehicle_type || '');
        setPlateNo(vehicle?.plate_number || ud?.plate_number || '');
      } catch (e) {
        Alert.alert('Profile', 'Unable to load profile. Please sign in.');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const onSave = async () => {
    setSaving(true);
    try {
      // Basic client-side validation: ensure we send at least one form of the name
      if (!firstName && !lastName && !fullName) {
        Alert.alert('Validation', 'Name is required');
        setSaving(false);
        return;
      }

      // Basic email validation (keep it light; server enforces uniqueness/format)
      if (!email || !String(email).includes('@')) {
        Alert.alert('Validation', 'Please enter a valid email address');
        setSaving(false);
        return;
      }

      const body: any = {
        // include multiple name variants to satisfy different backend expectations
        firstname: firstName || undefined,
        lastname: lastName || undefined,
        first_name: firstName || undefined,
        last_name: lastName || undefined,
        name: fullName || ((firstName || '') + (lastName ? ' ' + lastName : '')) || undefined,
        email: email || undefined,
        student_no: studentNo || undefined,
        id_number: studentNo || undefined,
        contact_number: contact || undefined,
        contact: contact || undefined,
        department: department || undefined,
      };
      // Optional vehicle payload handled by separate endpoint in many backends; include minimal plate
      if (plateNo) body.plate_number = plateNo;

      await apiFetch('/api/settings/profile', { method: 'PUT', body: JSON.stringify(body) });
      // Persist updated profile locally so other UI (hamburger menu) can pick it up
      try {
        const updated = await apiFetch('/api/settings/profile');
        await AsyncStorage.setItem('user_profile', JSON.stringify(updated));
        // notify other parts of the app that profile changed
        try { DeviceEventEmitter.emit('ProfileUpdated'); } catch (e) { /* ignore */ }
      } catch (e) {
        // non-fatal
        console.warn('Failed to refresh local profile cache after save', e);
      }
      Alert.alert('Profile', 'Profile saved');
      router.back();
    } catch (err:any) {
      const msg = (err && err.body && err.body.message) ? err.body.message : (err?.message || 'Save failed');
      Alert.alert('Save failed', String(msg));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 justify-center items-center bg-white">
        <ActivityIndicator size="large" color="#C34C4D" />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-[#F5F4F4]">
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View className="px-6 pt-10">
          {/* Back Button */}
          <TouchableOpacity className="mb-4" onPress={() => router.back()}>
            <Text className="text-[#C34C4D] text-lg font-bold">Back</Text>
          </TouchableOpacity>

          {/* Title */}
          <Text className="text-black text-3xl font-bold mb-6">Edit Information</Text>

          {/* Profile Image */}
          <View className="items-center mb-6">
            <Image
              source={require('../../assets/images/bulsu-logo.png')}
              style={{ width: 100, height: 100, borderRadius: 50, backgroundColor: '#fff' }}
            />
          </View>

          {/* Input Fields */}
          <View>
            <Text style={{ color: '#444', marginBottom: 6, fontWeight: '600' }}>Full Name</Text>
            <TextInput placeholder="Full Name" placeholderTextColor="#999" style={inputStyle} value={fullName} onChangeText={setFullName} />

            <Text style={{ color: '#444', marginBottom: 6, fontWeight: '600' }}>First Name (optional)</Text>
            <TextInput placeholder="First Name (optional)" placeholderTextColor="#999" style={inputStyle} value={firstName} onChangeText={setFirstName} />

            <Text style={{ color: '#444', marginBottom: 6, fontWeight: '600' }}>Last Name (optional)</Text>
            <TextInput placeholder="Last Name (optional)" placeholderTextColor="#999" style={inputStyle} value={lastName} onChangeText={setLastName} />

            <Text style={{ color: '#444', marginBottom: 6, fontWeight: '600' }}>Email</Text>
            <TextInput placeholder="Email" placeholderTextColor="#999" style={inputStyle} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />

            <Text style={{ color: '#444', marginBottom: 6, fontWeight: '600' }}>Student Number</Text>
            <TextInput placeholder="Student Number" placeholderTextColor="#999" style={inputStyle} value={studentNo} onChangeText={setStudentNo} />

            <Text style={{ color: '#444', marginBottom: 6, fontWeight: '600' }}>Contact No.</Text>
            <TextInput placeholder="Contact No." placeholderTextColor="#999" style={inputStyle} value={contact} onChangeText={setContact} />

            <Text style={{ color: '#444', marginBottom: 6, fontWeight: '600' }}>Department</Text>
            <TextInput placeholder="Select Department" placeholderTextColor="#999" style={inputStyle} value={department} onChangeText={setDepartment} />

            <Text style={{ color: '#444', marginBottom: 6, fontWeight: '600' }}>Vehicle Type</Text>
            <TextInput placeholder="Select Vehicle Type" placeholderTextColor="#999" style={inputStyle} value={vehicleType} onChangeText={setVehicleType} />

            <Text style={{ color: '#444', marginBottom: 6, fontWeight: '600' }}>Plate No.</Text>
            <TextInput placeholder="Plate No." placeholderTextColor="#999" style={inputStyle} value={plateNo} onChangeText={setPlateNo} />
          </View>

          {/* Action Buttons */}
          <View className="mt-8">
            <TouchableOpacity className="bg-[#C34C4D] rounded-lg py-3 items-center mb-4" onPress={onSave} disabled={saving}>
              <Text className="text-white font-bold">{saving ? 'Saving...' : 'Save'}</Text>
            </TouchableOpacity>
            <TouchableOpacity className="bg-[#F5F4F4] rounded-lg py-3 items-center border border-[#C34C4D]" onPress={() => router.back()}>
              <Text className="text-[#C34C4D] font-bold">Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const inputStyle = {
  backgroundColor: 'white',
  borderRadius: 8,
  borderWidth: 1,
  borderColor: '#C9C9C9',
  paddingHorizontal: 16,
  paddingVertical: 16,
  color: 'black',
  marginBottom: 10,
};

export default EditProfile;