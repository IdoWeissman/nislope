import { afterEach, describe, expect, it } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { setLocale } from '../../../web/src/lib/i18n/locale';
import { EmptyBlock, ErrorBlock } from '../components/States';
import { Text } from '../components/Text';

afterEach(() => act(() => setLocale('en')));

describe('Hebrew on the phone', () => {
  it('sets Hebrew in the phone’s own font at the same weight, without Archivo’s tracking', async () => {
    await render(<Text variant="headline">כותרת</Text>);
    const english = StyleSheet.flatten(screen.getByText('כותרת').props.style);
    expect(english.fontFamily).toBe('Archivo_800ExtraBold');

    await act(() => setLocale('he'));
    const hebrew = StyleSheet.flatten(screen.getByText('כותרת').props.style);
    expect(hebrew.fontFamily).toBeUndefined();
    expect(hebrew.fontWeight).toBe('800');
    expect(hebrew.letterSpacing).toBe(0);
  });

  it('shows shared controls in the current language', async () => {
    await act(() => setLocale('he'));
    await render(
      <>
        <ErrorBlock message="x" onRetry={() => undefined} />
        <EmptyBlock message="y" />
      </>,
    );
    expect(screen.getByRole('button', { name: 'לנסות שוב' })).toBeTruthy();
  });
});
