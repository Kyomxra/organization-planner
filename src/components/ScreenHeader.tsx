import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAppTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/ThemeContext';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
  variant?: 'clean' | 'hero';
}

/**
 * Unified modern screen header.
 * Supports a clean slate header for sub-pages and a deep brand curved hero header
 * with subtle orbital watermark arcs for top-level views.
 */
export function ScreenHeader({
  title,
  subtitle,
  onBack,
  rightSlot,
  variant = 'clean',
}: ScreenHeaderProps) {
  const { colors, mode } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, mode), [colors, mode]);

  if (variant === 'hero') {
    return (
      <View style={styles.heroWrapper}>
        {/* Subtle geometric Orbit watermark motif */}
        <View style={styles.watermark} pointerEvents="none">
          <Svg width={180} height={180} viewBox="0 0 180 180">
            <Circle cx="120" cy="48" r="56" stroke="rgba(255,255,255,0.07)" strokeWidth={1.5} fill="none" />
            <Circle cx="120" cy="48" r="84" stroke="rgba(255,255,255,0.05)" strokeWidth={1.5} fill="none" />
            <Path
              d="M36 96 C72 64, 134 38, 174 44"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth={2}
              fill="none"
            />
          </Svg>
        </View>

        <View style={styles.heroRow}>
          {onBack ? (
            <TouchableOpacity
              onPress={onBack}
              style={styles.heroBackBtn}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <Svg width={20} height={20} viewBox="0 0 24 24">
                <Path
                  d="M15 18L9 12L15 6"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </TouchableOpacity>
          ) : null}

          <View style={styles.titleBlock}>
            {subtitle ? <Text style={styles.heroSubtitle} numberOfLines={1}>{subtitle}</Text> : null}
            <Text style={styles.heroTitle} numberOfLines={1}>{title}</Text>
          </View>

          {rightSlot ? <View style={styles.rightWrap}>{rightSlot}</View> : null}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.cleanWrapper}>
      <View style={styles.cleanLeft}>
        {onBack ? (
          <TouchableOpacity
            onPress={onBack}
            style={styles.cleanBackBtn}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Svg width={19} height={19} viewBox="0 0 24 24">
              <Path
                d="M15 18L9 12L15 6"
                fill="none"
                stroke={colors.text}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </TouchableOpacity>
        ) : null}

        <View style={styles.titleBlock}>
          <Text style={styles.cleanTitle} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={styles.cleanSubtitle} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
      </View>

      {rightSlot ? <View style={styles.rightWrap}>{rightSlot}</View> : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors, mode: 'light' | 'dark') => {
  const heroBg = mode === 'dark' ? '#0F1E42' : colors.primaryDark;
  return StyleSheet.create({
    cleanWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 14,
      paddingBottom: 14,
      backgroundColor: colors.background,
    },
    cleanLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginRight: 10,
    },
    cleanBackBtn: {
      width: 40,
      height: 40,
      borderRadius: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    cleanTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.text,
      letterSpacing: -0.4,
    },
    cleanSubtitle: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
      marginTop: 2,
    },
    heroWrapper: {
      backgroundColor: heroBg,
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 26,
      borderBottomLeftRadius: 28,
      borderBottomRightRadius: 28,
      overflow: 'hidden',
      position: 'relative',
    },
    watermark: {
      position: 'absolute',
      top: -20,
      right: -20,
    },
    heroRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    heroBackBtn: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: 'rgba(255, 255, 255, 0.14)',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    heroTitle: {
      fontSize: 21,
      fontWeight: '700',
      color: '#FFFFFF',
      letterSpacing: -0.4,
    },
    heroSubtitle: {
      fontSize: 12,
      fontWeight: '500',
      color: 'rgba(255, 255, 255, 0.72)',
      marginBottom: 2,
    },
    titleBlock: {
      flex: 1,
    },
    rightWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
  });
};
