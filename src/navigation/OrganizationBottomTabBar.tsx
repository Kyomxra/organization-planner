import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useAppTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/ThemeContext';
import { useSpringPill } from '../theme/motion';

export type OrganizationTab = 'home' | 'calendar' | 'divisions';

interface OrganizationBottomTabBarProps {
  activeTab: OrganizationTab;
  onSelect: (tab: OrganizationTab) => void;
}

const tabs: Array<{ id: OrganizationTab; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'divisions', label: 'Divisions' },
];

export function OrganizationBottomTabBar({
  activeTab,
  onSelect,
}: OrganizationBottomTabBarProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const activeIndex = Math.max(0, tabs.findIndex((tab) => tab.id === activeTab));
  const pill = useSpringPill(activeIndex, tabs.length);

  return (
    <View style={styles.tabBar}>
      <View style={styles.tabTrack} onLayout={pill.onLayout}>
      <Animated.View pointerEvents="none" style={[styles.tabPill, { backgroundColor: colors.primarySoft }, pill.style]} />
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        const stroke = isActive ? colors.text : colors.muted;
        return (
          <TouchableOpacity
            key={tab.id}
            style={styles.tabItem}
            onPress={() => onSelect(tab.id)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={tab.label}
          >
            <Svg width={20} height={20} viewBox="0 0 24 24">
              {tab.id === 'calendar' && (
                <>
                  <Rect x="3" y="4" width="18" height="18" rx="3" stroke={stroke} strokeWidth={1.8} fill="none" />
                  <Path d="M16 2V6M8 2V6M3 10H21" stroke={stroke} strokeWidth={1.8} strokeLinecap="round" />
                </>
              )}
              {tab.id === 'home' && (
                <>
                  <Path d="M3 10.5L12 3L21 10.5V20C21 20.6 20.6 21 20 21H4C3.4 21 3 20.6 3 20V10.5Z" fill="none" stroke={stroke} strokeWidth={1.8} strokeLinejoin="round" />
                  <Path d="M9 21V12H15V21" fill="none" stroke={stroke} strokeWidth={1.8} />
                </>
              )}
              {tab.id === 'divisions' && (
                <>
                  <Circle cx="9" cy="7" r="4" stroke={stroke} strokeWidth={1.8} fill="none" />
                  <Path d="M2 19C2 15.5 5 13.5 9 13.5C13 13.5 16 15.5 16 19" stroke={stroke} strokeWidth={1.8} fill="none" strokeLinecap="round" />
                  <Circle cx="18" cy="8" r="3" stroke={stroke} strokeWidth={1.6} fill="none" />
                  <Path d="M17 14C19 14.5 21 15.5 21 18" stroke={stroke} strokeWidth={1.6} fill="none" strokeLinecap="round" />
                </>
              )}
            </Svg>
            <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>{tab.label}</Text>
          </TouchableOpacity>
        );
      })}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  tabBar: {
    marginHorizontal: 16,
    marginBottom: 12,
    height: 72,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
  },
  tabTrack: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabPill: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    left: 0,
    borderRadius: 28,
  },
  tabItem: {
    flex: 1,
    zIndex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 28,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.muted,
    marginTop: 3,
  },
  tabLabelActive: {
    color: colors.text,
    fontWeight: '700',
  },
});
