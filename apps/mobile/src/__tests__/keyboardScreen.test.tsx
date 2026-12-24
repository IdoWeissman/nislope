import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Keyboard, Platform, View, type KeyboardEvent } from 'react-native';
import AddExpenseScreen from '../../app/(app)/trips/[id]/expenses/add';
import { renderScreen } from './render';

/** The form under an 83px trip header and over an 80px tab bar, on an 844px phone. */
const HEADER = 83;
const FORM = 844 - HEADER - 80;

const measured = View.prototype as unknown as {
  measureInWindow: (done: (x: number, y: number, w: number, h: number) => void) => void;
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe.each(['android', 'ios'] as const)('New expense with the keyboard up on %s', (os) => {
  test('ends where the keyboard starts, so Save is above it', async () => {
    jest.replaceProperty(Platform, 'OS', os);
    const heard = new Map<string, (e?: KeyboardEvent) => void>();
    jest.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      heard.set(name.replace(/^keyboard(Will|Did)/, ''), listener as () => void);
      return { remove: () => undefined } as ReturnType<typeof Keyboard.addListener>;
    });
    jest
      .spyOn(measured, 'measureInWindow')
      .mockImplementation((done) => done(0, HEADER, 390, FORM));
    await renderScreen(<AddExpenseScreen />, { inTrip: true });
    // Layouts are relative to the parent: only measuring in the window finds the header.
    const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: FORM } } };
    await fireEvent(screen.getByTestId('keyboard-screen'), 'layout', layout);
    await fireEvent(screen.getByTestId('keyboard-space'), 'layout', {
      ...layout,
      persist: () => undefined,
    });

    const keyboardTop = 500;
    await act(async () =>
      heard.get('Show')!({
        duration: 0,
        easing: 'keyboard',
        endCoordinates: { screenX: 0, screenY: keyboardTop, width: 390, height: 344 },
      } as KeyboardEvent),
    );
    expect(screen.getByTestId('keyboard-space')).toHaveStyle({
      paddingBottom: HEADER + FORM - keyboardTop,
    });

    await act(async () => heard.get('Hide')!());
    expect(screen.getByTestId('keyboard-space')).toHaveStyle({ paddingBottom: 0 });
  });
});
