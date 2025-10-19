// Ensure gesture-handler is imported before any other library that may use it
import 'react-native-gesture-handler';

// Enable native screens to improve memory usage and performance
import { enableScreens } from 'react-native-screens';
enableScreens();

// Reanimated: ensure it's initialized early (Babel plugin is already configured)
// Importing the package here ensures native parts are registered early.
import 'react-native-reanimated';

// Finally, start the expo-router entry which bootstraps the app
import 'expo-router/entry';
