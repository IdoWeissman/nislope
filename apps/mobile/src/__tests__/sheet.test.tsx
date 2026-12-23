import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Sheet } from '../components/Sheet';
import { motion } from '../theme/tokens';

const at = (y: number) => ({ transform: [{ translateY: y }] });

async function openSheet(reduce: boolean) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduce);
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 360, height: 780 },
        insets: { top: 24, right: 0, bottom: 48, left: 0 },
      }}
    >
      <Sheet title="Language" onClose={() => undefined}>
        <Text>English</Text>
      </Sheet>
    </SafeAreaProvider>,
  );
  await fireEvent(screen.getByTestId('sheet'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 300 } },
  });
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Sheet', () => {
  it('raises the sheet alone, so the backdrop stays in place', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    await openSheet(false);
    const sheet = screen.getByTestId('sheet');
    // A sliding Modal would carry the backdrop up with the sheet.
    let modal = sheet.parent;
    while (modal && !modal.props.animationType) modal = modal.parent;
    expect(modal?.props.animationType).toBe('fade');
    // Starts its own height below the edge, then rises (the native driver doesn't run in tests).
    expect(sheet).toHaveStyle(at(300));
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 0, duration: motion.slide.duration }),
    );
  });

  it('is simply there when the phone asks for reduced motion', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    await openSheet(true);
    expect(timing).not.toHaveBeenCalled();
    expect(screen.getByTestId('sheet')).toHaveStyle(at(0));
  });
});
