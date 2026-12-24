import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, View, type StyleProp, type ViewStyle } from 'react-native';

/**
 * A full-screen form's outer view: it ends where the keyboard starts, so a button pinned to the
 * bottom stays in reach and the fields scroll above it (rules M1–M4). Android needs it as much as
 * iOS: the app draws edge to edge, so the system no longer shrinks the window for the keyboard.
 *
 * KeyboardAvoidingView knows its place only inside its parent and takes that for the screen's, so
 * under the trip header it would stop a header's height short. This measures where it really is.
 */
export function KeyboardScreen({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const view = useRef<ComponentRef<typeof View>>(null);
  const [top, setTop] = useState(0);
  return (
    <View
      ref={view}
      testID="keyboard-screen"
      onLayout={() => view.current?.measureInWindow((_x, y) => setTop(y))}
      style={[{ flex: 1 }, style]}
    >
      <KeyboardAvoidingView
        testID="keyboard-space"
        behavior="padding"
        keyboardVerticalOffset={top}
        style={{ flex: 1 }}
      >
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}
