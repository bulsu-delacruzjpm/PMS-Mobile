import React from 'react';
import { View, Image } from 'react-native';
import HamburgerMenu from './Hamburger-menu';

export default function HeaderLeft() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <HamburgerMenu />
      <Image source={require('../assets/images/bulsu-logo.png')} style={{ width: 34, height: 34, borderRadius: 17, marginLeft: 8 }} />
    </View>
  );
}
