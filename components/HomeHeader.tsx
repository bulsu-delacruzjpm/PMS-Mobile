import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import HamburgerMenu from './Hamburger-menu';

type Props = {
  title?: string;
};

export default function HomeHeader({ title }: Props) {
  return (
    <View style={styles.headerContainer}>
      <View style={styles.innerRow}>
        <HamburgerMenu />
        <Image source={require('../assets/images/bulsu-logo.png')} style={styles.logo} />
        <Text style={styles.title}>{title || ''}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: '#D32F2F',
    paddingTop: 40,
    paddingBottom: 12,
    paddingHorizontal: 16,
  },
  innerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginLeft: 8,
  },
  title: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 12,
  },
});
