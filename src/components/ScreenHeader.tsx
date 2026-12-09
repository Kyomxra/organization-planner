import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAppTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/ThemeContext';
import { typography } from '../theme/typography';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
  variant?: 'clean' | 'hero' | 'blue';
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

  if (variant === 'blue') {
    return (
      <View style={styles.blueWrapper}>
        <View style={styles.blueLeft}>
          {onBack ? (
            <TouchableOpacity
              onPress={onBack}
              style={styles.blueBackBtn}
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

          <View style={styles.blueTitleBlock}>
            <Text style={styles.blueTitle} numberOfLines={1}>{title}</Text>
            {subtitle ? <Text style={styles.blueSubtitle} numberOfLines={1}>{subtitle}</Text> : null}
          </View>
        </View>

        {rightSlot ? <View style={styles.rightWrap}>{rightSlot}</View> : null}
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
    blueWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingTop: 18,
      paddingBottom: 16,
      backgroundColor: colors.primaryDark,
    },
    blueLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginRight: 10,
    },
    blueBackBtn: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: 'rgba(255,255,255,0.14)',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    blueTitleBlock: {
      flex: 1,
    },
    blueTitle: {
      fontSize: 19,
      fontWeight: '800',
      color: '#FFFFFF',
    },
    blueSubtitle: {
      marginTop: 3,
      fontSize: 11,
      color: 'rgba(255,255,255,0.72)',
    },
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
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    cleanTitle: {
      ...typography.h2,
      color: colors.text,
    },
    cleanSubtitle: {
      ...typography.caption,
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
      ...typography.h2,
      color: '#FFFFFF',
    },
    heroSubtitle: {
      ...typography.caption,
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
