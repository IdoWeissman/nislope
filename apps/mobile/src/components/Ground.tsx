import type { ReactNode } from 'react';
import { View } from 'react-native';
import { ground } from '../theme/tokens';

/**
 * The gradient ground (rules §1.1) under every screen of a stack: pass `onGround` as the stack's
 * `screenLayout`. A native stack's own `contentStyle` draws a background colour but no gradient.
 */
export function onGround({ children }: { children: ReactNode }) {
  return <View style={[{ flex: 1 }, ground]}>{children}</View>;
}
