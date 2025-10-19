import { useRouter } from "expo-router";
import { Bell, Info, Menu, Settings, TriangleAlert } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Image,
  Modal,
  Pressable,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { apiFetch, isRole } from "../app/_lib/api";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';

const { width } = Dimensions.get("window");

export default function HamburgerMenu() {
  const router = useRouter();
  const [menuVisible, setMenuVisible] = useState(false);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const slideAnimation = useRef(new Animated.Value(-width)).current;

  // Load user profile data
  useEffect(() => {
    const loadUserProfile = async () => {
      try {
        // Try local cache first
        const cached = await AsyncStorage.getItem('user_profile');
        if (cached) {
          setUserProfile(JSON.parse(cached));
          setLoading(false);
        }

        // Always attempt a fresh fetch to ensure latest data
        const profile = await apiFetch('/api/settings/profile');
        setUserProfile(profile);
      } catch (error) {
        console.warn('Failed to load user profile:', error);
      } finally {
        setLoading(false);
      }
    };
    loadUserProfile();

    // Listen for profile updates emitted by edit screens
    const listener = DeviceEventEmitter.addListener('ProfileUpdated', async () => {
      try {
        const profile = await apiFetch('/api/settings/profile');
        setUserProfile(profile);
      } catch (e) {
        console.warn('Failed to refresh profile on ProfileUpdated event', e);
      }
    });

    return () => {
      listener.remove();
    };
  }, []);

  useEffect(() => {
    Animated.timing(slideAnimation, {
      toValue: menuVisible ? 0 : -width,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [menuVisible]);

  // Get user display name and role
  const getUserDisplayName = () => {
    if (!userProfile) return 'User';
    const profile = userProfile?.data ?? userProfile;
    return profile?.name || profile?.user?.name || profile?.userDetail?.firstname || 'User';
  };

  const getUserRole = () => {
    if (!userProfile) return '';
    const profile = userProfile?.data ?? userProfile;
    const roleName = profile?.role?.name || profile?.user?.role?.name || '';
    
    // Map role names to display names
    const roleMap: Record<string, string> = {
      'Student': 'Student',
      'Faculty': 'Faculty Member', 
      'Employee': 'Employee',
      'Guard': 'Security Guard',
      'Admin': 'Administrator'
    };
    
    return roleMap[roleName] || roleName || 'User';
  };

  const getUserDepartment = () => {
    if (!userProfile) return '';
    const profile = userProfile?.data ?? userProfile;
    return profile?.userDetail?.department || profile?.user?.userDetail?.department || '';
  };

  const isGuardUser = () => {
    return userProfile && (isRole(userProfile, 'Guard') || isRole(userProfile, 7));
  };

  return (
    <>
      {/* Hamburger Button */}
      <TouchableOpacity onPress={() => setMenuVisible(true)}>
        <Menu color="#000" size={30} />
      </TouchableOpacity>

      {/* Modal */}
      <Modal transparent visible={menuVisible} animationType="none">
        {/* Overlay */}
        <Pressable
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)" }}
          onPress={() => setMenuVisible(false)}
        />

        {/* Sliding Menu */}
        <Animated.View
          style={{
            transform: [{ translateX: slideAnimation }],
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: width * 0.75,
            height: "100%",
            backgroundColor: "#fff",
          }}
        >
          {/* Red Header */}
          <View style={{ backgroundColor: "#D32F2F", padding: 20 }}>
            <Image
              source={require("../assets/images/bulsu-logo.png")}
              style={{
                width: 60,
                height: 60,
                borderRadius: 30,
                marginBottom: 10,
              }}
            />
            {loading ? (
              <Text style={{ color: "#fff", fontSize: 16 }}>Loading...</Text>
            ) : (
              <>
                <Text style={{ color: "#fff", fontSize: 18, fontWeight: "bold" }}>
                  Hi, {getUserDisplayName()}!
                </Text>
                <Text style={{ color: "#fff", fontSize: 14 }}>
                  {getUserRole()}
                </Text>
                {getUserDepartment() ? (
                  <Text style={{ color: "#fff", fontSize: 14 }}>
                    {getUserDepartment()}
                  </Text>
                ) : null}
              </>
            )}
          </View>

          {/* Categories */}
          <View style={{ padding: 20 }}>
            <Text style={{ fontSize: 16, fontWeight: "bold", marginBottom: 20 }}>
              Menu
            </Text>

            {/* Inbox - Available for all users */}
            <TouchableOpacity
              onPress={() => {
                setMenuVisible(false);
                router.push('/main-home/inbox');
              }}
              style={{ flexDirection: "row", alignItems: "center", marginBottom: 20 }}
            >
              <Info color="#000" size={20} />
              <Text style={{ marginLeft: 10, fontSize: 16 }}>Inbox</Text>
            </TouchableOpacity>

            {/* Contacts - Available for all users */}
            <TouchableOpacity
              onPress={() => {
                setMenuVisible(false);
                router.push('/main-home/contact');
              }}
              style={{ flexDirection: "row", alignItems: "center", marginBottom: 20 }}
            >
              <Bell color="#000" size={20} />
              <Text style={{ marginLeft: 10, fontSize: 16 }}>Contacts</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMenuVisible(false);
                router.push('/drawer-navigation/incidentreport');
              }}
              style={{ flexDirection: "row", alignItems: "center", marginBottom: 20 }}
            >
              <TriangleAlert color="#000" size={20} />
              <Text style={{ marginLeft: 10, fontSize: 16 }}>Report Incident</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMenuVisible(false);
                router.push('/drawer-navigation/feedbackview');
              }}
              style={{ flexDirection: "row", alignItems: "center", marginBottom: 20 }}
            >
              <Bell color="#000" size={20} />
              <Text style={{ marginLeft: 10, fontSize: 16 }}>Feedback</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMenuVisible(false);
                router.push('/drawer-navigation/about');
              }}
              style={{ flexDirection: "row", alignItems: "center", marginBottom: 20 }}
            >
              <Info color="#000" size={20} />
              <Text style={{ marginLeft: 10, fontSize: 16 }}>About Us</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMenuVisible(false);
                router.push('/drawer-navigation/settings');
              }}
              style={{ flexDirection: "row", alignItems: "center", marginBottom: 20 }}
            >
              <Settings color="#000" size={20} />
              <Text style={{ marginLeft: 10, fontSize: 16 }}>Settings</Text>
            </TouchableOpacity>
          </View>

          {/* Log-out */}
                    <TouchableOpacity
            onPress={() => {
              setMenuVisible(false);
              router.push({ pathname: '/login/login' } as any);
            }}
            style={{
              position: "absolute",
              bottom: 30,
              left: 0,
              right: 0,
              alignItems: "center",
            }}
          >
            <Text style={{ color: "#D32F2F", fontSize: 16, textAlign: "center" }}>Log-out</Text>
          </TouchableOpacity>
        </Animated.View>
      </Modal>
    </>
  );
}