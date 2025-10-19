import React from 'react';
import { TouchableOpacity, View, Image } from 'react-native';
import { Menu } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import HamburgerMenu from './Hamburger-menu';

// LogoHamburger: show the app logo and the menu button together
export default function LogoHamburger() {
  const router = useRouter();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Image source={require('../assets/images/bulsu-logo.png')} style={{ width: 36, height: 36, borderRadius: 18, marginRight: 8 }} />
      {/* Keep the HamburgerMenu behavior (it shows the sliding menu) */}
      <HamburgerMenu />
    </View>
  );
}
