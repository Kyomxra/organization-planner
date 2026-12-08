import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * Height of the software keyboard on Android and web.
 * iOS sheets already lift with KeyboardAvoidingView, so this stays 0 there
 * and the two offsets are not stacked.
 */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    if (Platform.OS === 'ios') return;

    const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
      setInset(event.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setInset(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return inset;
}
