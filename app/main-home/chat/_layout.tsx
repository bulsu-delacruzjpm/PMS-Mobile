import { Stack } from 'expo-router';

export default function ChatLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false, // Let the parent layout handle the header
      }}
    />
  );
}