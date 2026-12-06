import { useEffect } from 'react';
import { LayoutChangeEvent } from 'react-native';
import {
  cancelAnimation,
  Easing,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const pressSpring = { damping: 18, stiffness: 420, mass: 0.4 };
const pillSpring = { damping: 16, stiffness: 180, mass: 0.6 };

export function pressScale(scale: SharedValue<number>, pressed: boolean) {
  scale.value = withSpring(pressed ? 0.96 : 1, pressSpring);
}

export function riseIn(progress: SharedValue<number>, delay = 0) {
  progress.value = withDelay(
    delay,
    withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }),
  );
}

export function startFloat(offset: SharedValue<number>) {
  offset.value = withRepeat(
    withSequence(
      withTiming(-8, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
      withTiming(0, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
    ),
    -1,
    false,
  );
}

export function stopMotion(value: SharedValue<number>) {
  cancelAnimation(value);
}

export function useSpringPill(activeIndex: number, count: number) {
  const index = useSharedValue(activeIndex);
  const width = useSharedValue(0);

  useEffect(() => {
    index.value = withSpring(activeIndex, pillSpring);
  }, [activeIndex, index]);

  const onLayout = (event: LayoutChangeEvent) => {
    width.value = event.nativeEvent.layout.width;
  };

  const style = useAnimatedStyle(() => {
    const slot = width.value / count;
    return {
      width: Math.max(slot - 8, 0),
      transform: [{ translateX: index.value * slot + 4 }],
    };
  });

  return { style, onLayout };
}
