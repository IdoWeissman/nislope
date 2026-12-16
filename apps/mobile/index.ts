// The confirmation buttons' background task must exist before the app renders (a headless start
// renders nothing), so it's defined here, then Expo Router starts the app.
import './src/lib/confirmationTask';
import 'expo-router/entry';
