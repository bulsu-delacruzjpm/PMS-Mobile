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
    <View style={{ flex: 1, backgroundColor: '#F5F7FA' }}>
      {/* Header */}
      <View
        style={{
          backgroundColor: '#D32F2F',
          height: 140,
          justifyContent: 'flex-end',
          paddingBottom: 20,
          paddingHorizontal: 16,
          shadowColor: '#000',
          shadowOpacity: 0.15,
          shadowRadius: 6,
          elevation: 4,
        }}
      >
        <Text
          style={{
            color: 'white',
            fontSize: 26,
            fontWeight: '700',
            textAlign: 'center',
            letterSpacing: 0.5,
          }}
        >
          My Vehicles
        </Text>
      </View>

      {/* Vehicle List */}
      <FlatList
        data={vehicles}
        keyExtractor={(i: any) => String(i.id)}
        contentContainerStyle={{ padding: 16 }}
        renderItem={({ item }) => (
          <View
            style={{
              backgroundColor: '#fff',
              padding: 18,
              borderRadius: 12,
              marginBottom: 16,
              shadowColor: '#C34C4D',
              shadowOpacity: 0.08,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 3 },
              elevation: 3,
            }}
          >
            {/* Plate Number */}
            <Text
              style={{
                fontWeight: '700',
                fontSize: 20,
                marginBottom: 10,
                color: '#C34C4D',
              }}
            >
              {item.plate_number || item.plate || '—'}
            </Text>

            {/* Vehicle Details */}
            <View style={{ marginBottom: 12 }}>
              <Text style={{ color: '#444', marginBottom: 4 }}>
                Type: <Text style={{ fontWeight: '500' }}>{item.vehicle_type || '—'}</Text>
              </Text>
              {item.brand && (
                <Text style={{ color: '#444', marginBottom: 4 }}>
                  Brand: <Text style={{ fontWeight: '500' }}>{item.brand}</Text>
                </Text>
              )}
              {item.model && (
                <Text style={{ color: '#444', marginBottom: 4 }}>
                  Model: <Text style={{ fontWeight: '500' }}>{item.model}</Text>
                </Text>
              )}
              {item.vehicle_color && (
                <Text style={{ color: '#444', marginBottom: 4 }}>
                  Color: <Text style={{ fontWeight: '500' }}>{item.vehicle_color}</Text>
                </Text>
              )}
            </View>

            {/* Actions */}
            <View style={{ flexDirection: 'row', marginTop: 8 }}>
              <TouchableOpacity
                onPress={() => confirmDelete(item.id)}
                style={{
                  backgroundColor: '#e53935',
                  paddingVertical: 10,
                  paddingHorizontal: 16,
                  borderRadius: 8,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: 'white', fontWeight: '600', fontSize: 14 }}>
                  Delete Vehicle
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </View>
  );
}
