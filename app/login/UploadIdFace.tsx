import { useRouter } from 'expo-router';
import React, { useState, useEffect } from 'react';
import { SafeAreaView, StatusBar, Text, TouchableOpacity, View, Image, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { setSignup, getSignup } from '../_lib/signupStore';

export default function UploadIdFace() {
	const router = useRouter();
	const signup = getSignup();

	const [id1Uri, setId1Uri] = useState<string | null>(signup.id1_path ?? null);
	const [id2Uri, setId2Uri] = useState<string | null>(signup.id2_path ?? null);
	const [id1Name, setId1Name] = useState<string | null>(signup.id1_name ?? null);
	const [id2Name, setId2Name] = useState<string | null>(signup.id2_name ?? null);
	const [role, setRole] = useState<number>(Number(signup.role || 0));

	useEffect(() => {
		const s = getSignup();
		setRole(Number(s.role || 0));
		setId1Uri(s.id1_path ?? null);
		setId2Uri(s.id2_path ?? null);
		setId1Name(s.id1_name ?? null);
		setId2Name(s.id2_name ?? null);
	}, []);

	const pickImage = async (slot: 1 | 2) => {
		try {
			const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8, allowsEditing: false });
			if (!res) return;
			const asset = (res as any).assets ? (res as any).assets[0] : (res as any);
			if (!asset) return;
			const uri: string = asset.uri;
			if (slot === 1) {
				setId1Uri(uri);
				const nm = asset.fileName || 'ID1';
				setId1Name(nm);
				setSignup({ id1_path: uri, id1_name: nm });
			} else {
				setId2Uri(uri);
				const nm = asset.fileName || (role === 3 ? 'COR' : 'ID2');
				setId2Name(nm);
				setSignup({ id2_path: uri, id2_name: nm });
			}
		} catch (e) {
			console.warn('[UploadIdFace] pickImage failed', e);
			Alert.alert('Error', 'Failed to pick image.');
		}
	};

	const takePhoto = async (slot: 1 | 2) => {
		try {
			const res = await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8, allowsEditing: false });
			if (!res) return;
			const asset = (res as any).assets ? (res as any).assets[0] : (res as any);
			if (!asset) return;
			const uri: string = asset.uri;
			if (slot === 1) {
				setId1Uri(uri);
				const nm = asset.fileName || 'ID1';
				setId1Name(nm);
				setSignup({ id1_path: uri, id1_name: nm });
			} else {
				setId2Uri(uri);
				const nm = asset.fileName || (role === 3 ? 'COR' : 'ID2');
				setId2Name(nm);
				setSignup({ id2_path: uri, id2_name: nm });
			}
		} catch (e) {
			console.warn('[UploadIdFace] takePhoto failed', e);
			Alert.alert('Error', 'Failed to take photo.');
		}
	};

		const continueNext = async () => {
			// Require both IDs for all roles
			if (!id1Uri && !id2Uri) return Alert.alert('Missing IDs', 'Please provide two ID documents (ID 1 and ID 2).');
			if (!id1Uri) return Alert.alert('Missing ID 1', 'Please provide ID 1.');
			if (!id2Uri) return Alert.alert('Missing ID 2', 'Please provide ID 2.');
			// For students, ensure ID 2 is labeled COR
			if (role === 3 && id2Uri) setSignup({ id2_name: id2Name || 'COR' });
			// Persist the chosen names and URIs (already done during pick/take but ensure final state)
				setSignup({ id1_path: id1Uri || '', id1_name: id1Name || '' });
				setSignup({ id2_path: id2Uri || '', id2_name: id2Name || (role === 3 ? 'COR' : 'ID2') });
			router.push({ pathname: '/login/UploadOrCr' } as any);
		};

	const id2Label = role === 3 ? 'ID 2 (COR)' : 'ID 2';

	return (
		<SafeAreaView className="flex-1 bg-white px-6">
			<StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
			{/* Top-right small continue arrow */}
			<TouchableOpacity
				style={{ position: 'absolute', top: 14, right: 12, zIndex: 30, padding: 8, borderRadius: 20, backgroundColor: '#C34C4D' }}
				onPress={continueNext}
				accessibilityLabel="Continue"
			>
				<Text style={{ color: '#fff', fontSize: 18 }}>→</Text>
			</TouchableOpacity>
			<Text className="text-2xl font-bold mt-8">Upload IDs</Text>
			<View className="mt-4">
				<Text>Please provide two ID documents if available.</Text>

				<View style={{ marginTop: 12 }}>
					<Text style={{ fontWeight: '600' }}>ID 1</Text>
					<View style={{ flexDirection: 'row', marginTop: 8, gap: 8 }}>
						<TouchableOpacity className="bg-gray-200 rounded p-3" onPress={() => pickImage(1)}>
							<Text>Pick ID 1</Text>
						</TouchableOpacity>
						<TouchableOpacity className="bg-gray-200 rounded p-3" onPress={() => takePhoto(1)}>
							<Text>Take ID 1</Text>
						</TouchableOpacity>
					</View>
					{id1Uri ? (
						<View style={{ marginTop: 12, width: 160, height: 100 }}>
							<Image source={{ uri: id1Uri }} style={{ width: 160, height: 100 }} />
							{id1Name ? <Text style={{ fontSize: 12, color: '#444' }}>{id1Name}</Text> : null}
						</View>
					) : null}
				</View>

						<View style={{ marginTop: 18 }}>
							<Text style={{ fontWeight: '600' }}>{id2Label}</Text>
							<Text style={{ fontSize: 12, color: '#666' }}>{role === 3 ? 'Students: ID 2 must be your Certificate of Registration (COR). Please upload your COR.' : 'Optional second ID'}</Text>
							<View style={{ flexDirection: 'row', marginTop: 8, gap: 8 }}>
								<TouchableOpacity className="bg-gray-200 rounded p-3" onPress={() => pickImage(2)}>
									<Text>{role === 3 ? 'Pick COR' : 'Pick ID 2'}</Text>
								</TouchableOpacity>
								<TouchableOpacity className="bg-gray-200 rounded p-3" onPress={() => takePhoto(2)}>
									<Text>{role === 3 ? 'Take COR' : 'Take ID 2'}</Text>
								</TouchableOpacity>
							</View>
					{id2Uri ? (
						<View style={{ marginTop: 12, width: 160, height: 100 }}>
							<Image source={{ uri: id2Uri }} style={{ width: 160, height: 100 }} />
							{id2Name ? <Text style={{ fontSize: 12, color: '#444' }}>{id2Name}</Text> : null}
						</View>
					) : null}
				</View>

				{/* bottom continue removed - top-right arrow used instead */}
			</View>
		</SafeAreaView>
	);
}

