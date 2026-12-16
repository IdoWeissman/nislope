import Constants from 'expo-constants';

/**
 * "Simulate a payment" (Settings) shows in development: the dev server, the Nislope Dev builds
 * and the CI smoke-test build (app.config.ts → extra.simulatePayments). Never in store builds.
 */
export function canSimulatePayments(): boolean {
  return __DEV__ || Constants.expoConfig?.extra?.simulatePayments === true;
}
