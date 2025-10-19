import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Alert, FlatList } from 'react-native';
import { apiFetch } from '../_lib/api';

export default function VehiclesScreen() {
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        // First get current user info
        const userRes = await apiFetch('/api/settings/profile');
        const user = userRes?.data ?? userRes ?? {};
        const currentUserId = user?.id;
        
        if (currentUserId) {
          // Get all vehicles and filter by current user ID
          const vehiclesRes = await apiFetch('/api/vehicles');
          const allVehicles = vehiclesRes?.data ?? vehiclesRes ?? [];
          const userVehicles = allVehicles.filter((v: any) => v.user_id === currentUserId);
          if (mounted) setVehicles(userVehicles);
        } else {
          // Fallback to profile vehicles if user ID not found
          const vs = user?.vehicles || user?.my_vehicles || [];
          if (mounted) setVehicles(vs);
        }
      } catch (e) {
        console.warn('Failed to load vehicles', e);
      } finally { 
        if (mounted) setLoading(false); 
      }
    })();
    return () => { mounted = false; };
  }, []);

  const confirmDelete = (id: number) => {
    Alert.alert('Delete vehicle', 'Are you sure you want to delete this vehicle? This action cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => doDelete(id) }
    ]);
  };

  const doDelete = async (id: number) => {
    try {
      await apiFetch(`/api/vehicles/${id}`, { method: 'DELETE' });
      setVehicles(prev => prev.filter(v => v.id !== id));
    } catch (e:any) {
      Alert.alert('Delete failed', String(e?.message || JSON.stringify(e) || e));
    }
  };

  return (
    <View style={{ flex: 1, padding: 16 }}>
      <Text style={{ fontSize: 20, fontWeight: '700', marginBottom: 12 }}>Your Vehicles</Text>
      <FlatList
        data={vehicles}
        keyExtractor={(i:any) => String(i.id)}
        renderItem={({item}) => (
          <View style={{ backgroundColor: '#fff', padding: 16, borderRadius: 8, marginBottom: 12, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 4, elevation: 2 }}>
            <Text style={{ fontWeight: '700', fontSize: 18, marginBottom: 8, color: '#333' }}>{item.plate_number || item.plate || '—'}</Text>
            <View style={{ marginBottom: 12 }}>
              <Text style={{ color: '#666', marginBottom: 4 }}>Type: {item.vehicle_type || '—'}</Text>
              {item.brand && <Text style={{ color: '#666', marginBottom: 4 }}>Brand: {item.brand}</Text>}
              {item.model && <Text style={{ color: '#666', marginBottom: 4 }}>Model: {item.model}</Text>}
              {item.vehicle_color && <Text style={{ color: '#666', marginBottom: 4 }}>Color: {item.vehicle_color}</Text>}
            </View>
            <View style={{ flexDirection: 'row', marginTop: 8 }}>
              <TouchableOpacity onPress={() => confirmDelete(item.id)} style={{ backgroundColor: '#e53935', padding: 10, borderRadius: 6, flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ color: 'white', fontWeight: '600' }}>Delete Vehicle</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </View>
  );
}
