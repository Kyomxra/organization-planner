import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { confirmAction, showMessage, showToast } from '../../auth/utils/feedback';

interface ProfileScreenProps {
  userName: string;
  userEmail: string;
  onBack: () => void;
  showBackButton: boolean;
  onSaveName: (name: string) => Promise<boolean>;
  onSignOut: () => void;
}

export function ProfileScreen({
  userName,
  userEmail,
  onBack,
  showBackButton,
  onSaveName,
  onSignOut,
}: ProfileScreenProps) {
  const { colors, mode, setMode } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, mode), [colors, mode]);
  const [displayName, setDisplayName] = useState(userName);
  const [isSavingName, setIsSavingName] = useState(false);

  const initials = userName
    .split(/\s+/)
    .map((part) => part[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'U';

  const hasNameChanges = displayName.trim() !== userName.trim();

  const handleSaveName = async () => {
    const name = displayName.trim();
    if (!name) {
      showMessage('Name required', 'Enter a name before saving.');
      return;
    }
    setIsSavingName(true);
    const saved = await onSaveName(name);
    setIsSavingName(false);
    if (saved) showToast('success', 'Profile updated', 'Your account name has been saved.');
  };

  const handleLogoutPress = () => {
    confirmAction('Log out?', 'Are you sure you want to log out?', onSignOut, 'Log out');
  };

  return (
    <View style={styles.root}>
      {/* Deep Brand Hero Header */}
      <View style={styles.heroHeader}>
        {/* Top Navigation Row */}
        <View style={[styles.topNav, !showBackButton && styles.topNavCentered]}>
          {showBackButton && (
            <TouchableOpacity onPress={onBack} style={styles.heroBackBtn} hitSlop={10} accessibilityLabel="Go back">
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
          )}
          <Text style={[styles.heroTitle, !showBackButton && styles.heroTitleCentered]}>Profile</Text>
        </View>

        {/* Centered Avatar + Name */}
        <View style={styles.heroProfile}>
          <View style={styles.avatarRingOuter}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarInitials}>{initials}</Text>
            </View>
          </View>
          <Text style={styles.heroName}>{userName}</Text>
          <Text style={styles.heroEmail}>{userEmail}</Text>
        </View>
      </View>

      {/* Rounded Sheet Body */}
      <ScrollView
        style={styles.sheetScroll}
        contentContainerStyle={styles.sheetContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionHeading}>Account</Text>
        <View style={styles.groupedCard}>
          {/* Account Name */}
          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: colors.primarySoft }]}>
              <Svg width={18} height={18} viewBox="0 0 24 24">
                <Circle cx="12" cy="8" r="4" fill="none" stroke={colors.primary} strokeWidth={1.9} />
                <Path d="M4 20C4 16 7.5 14 12 14C16.5 14 20 16 20 20" stroke={colors.primary} strokeWidth={1.9} fill="none" strokeLinecap="round" />
              </Svg>
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowMicroLabel}>Full name</Text>
              <TextInput
                style={styles.nameInput}
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Your name"
                placeholderTextColor={colors.placeholder}
                accessibilityLabel="Account name"
              />
            </View>
            <TouchableOpacity
              style={[styles.inlineSavePill, !hasNameChanges && styles.inlineSavePillMuted]}
              onPress={() => { void handleSaveName(); }}
              disabled={isSavingName}
              activeOpacity={0.8}
            >
              <Text style={[styles.inlineSaveText, !hasNameChanges && styles.inlineSaveTextMuted]}>
                {isSavingName ? 'Saving…' : 'Save name'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.rowDivider} />

          {/* Email */}
          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: colors.secondarySoft }]}>
              <Svg width={18} height={18} viewBox="0 0 24 24">
                <Path d="M4 4H20C21.1 4 22 4.9 22 6V18C22 19.1 21.1 20 20 20H4C2.9 20 2 19.1 2 18V6C2 4.9 2.9 4 4 4Z" stroke={colors.secondary} strokeWidth={1.9} fill="none" />
                <Path d="M22 6L12 13L2 6" stroke={colors.secondary} strokeWidth={1.9} strokeLinecap="round" fill="none" />
              </Svg>
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowMicroLabel}>Email address</Text>
              <Text style={styles.rowValue}>{userEmail}</Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionHeading}>Preferences</Text>
        <View style={styles.groupedCard}>
          <View style={styles.rowItem}>
            <View style={[styles.rowIconBox, { backgroundColor: colors.accentSoft }]}>
              <Svg width={18} height={18} viewBox="0 0 24 24">
                <Path
                  d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
                  stroke={colors.accent}
                  strokeWidth={1.9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              </Svg>
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowTitle}>Dark mode</Text>
              <Text style={styles.rowSubtitle}>
                {mode === 'dark' ? 'On' : 'Off'}
              </Text>
            </View>
            <Switch
              accessibilityLabel="Dark mode"
              value={mode === 'dark'}
              onValueChange={(enabled) => {
                void setMode(enabled ? 'dark' : 'light');
              }}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="#FFFFFF"
              ios_backgroundColor={colors.border}
            />
          </View>
        </View>

        {/* Bottom Log Out Row */}
        <TouchableOpacity
          style={styles.logoutCard}
          onPress={handleLogoutPress}
          activeOpacity={0.85}
        >
          <View style={styles.logoutLeft}>
            <View style={[styles.rowIconBox, { backgroundColor: colors.dangerSoft }]}>
              <Svg width={18} height={18} viewBox="0 0 24 24">
                <Path
                  d="M9 21H5C4.5 21 4 20.8 3.6 20.4C3.2 20 3 19.5 3 19V5C3 4.5 3.2 4 3.6 3.6C4 3.2 4.5 3 5 3H9"
                  stroke={colors.danger}
                  strokeWidth={2}
                  strokeLinecap="round"
                  fill="none"
                />
                <Path d="M16 17L21 12L16 7M21 12H9" stroke={colors.danger} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </Svg>
            </View>
            <Text style={styles.logoutCardText}>Log out</Text>
          </View>
          <Svg width={16} height={16} viewBox="0 0 20 20">
            <Path d="M7 4L13 10L7 16" fill="none" stroke={colors.danger} strokeWidth={2} strokeLinecap="round" />
          </Svg>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: ThemeColors, mode: 'light' | 'dark') => {
  const heroBg = mode === 'dark' ? '#0F1E42' : colors.primaryDark;
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    heroHeader: {
      backgroundColor: heroBg,
      paddingHorizontal: 20,
      paddingTop: 14,
      paddingBottom: 42,
    },
    topNav: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-start',
      marginBottom: 22,
    },
    topNavCentered: {
      justifyContent: 'center',
    },
    heroBackBtn: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: 'rgba(255,255,255,0.14)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: '#FFFFFF',
      letterSpacing: -0.3,
      marginLeft: 12,
    },
    heroTitleCentered: {
      marginLeft: 0,
    },
    heroProfile: {
      alignItems: 'center',
    },
    avatarRingOuter: {
      width: 96,
      height: 96,
      borderRadius: 48,
      borderWidth: 2.5,
      borderColor: colors.accent,
      padding: 4,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 12,
    },
    avatarCircle: {
      width: '100%',
      height: '100%',
      borderRadius: 44,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarInitials: {
      color: '#FFFFFF',
      fontSize: 28,
      fontWeight: '800',
      letterSpacing: -0.5,
    },
    heroName: {
      fontSize: 20,
      fontWeight: '800',
      color: '#FFFFFF',
      letterSpacing: -0.3,
    },
    heroEmail: {
      fontSize: 13,
      color: 'rgba(255,255,255,0.72)',
      marginTop: 4,
    },
    sheetScroll: {
      flex: 1,
      backgroundColor: colors.background,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      marginTop: -24,
    },
    sheetContent: {
      paddingHorizontal: 20,
      paddingTop: 24,
      paddingBottom: 40,
    },
    sectionHeading: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.muted,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginBottom: 10,
      marginTop: 6,
      marginLeft: 4,
    },
    groupedCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      paddingHorizontal: 16,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 20,
    },
    rowItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 13,
      gap: 12,
    },
    rowDivider: {
      height: 1,
      backgroundColor: colors.borderSubtle,
      marginLeft: 50,
    },
    rowIconBox: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowBody: {
      flex: 1,
    },
    rowMicroLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.muted,
      marginBottom: 2,
    },
    nameInput: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
      paddingVertical: 0,
      paddingHorizontal: 0,
    },
    rowValue: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
    },
    rowTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    rowSubtitle: {
      fontSize: 12,
      color: colors.muted,
      marginTop: 2,
    },
    inlineSavePill: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 10,
      backgroundColor: colors.primary,
    },
    inlineSavePillMuted: {
      backgroundColor: colors.primarySoft,
    },
    inlineSaveText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    inlineSaveTextMuted: {
      color: colors.primary,
    },
    logoutCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderRadius: 14,
      paddingHorizontal: 16,
      paddingVertical: 13,
      borderWidth: 1,
      borderColor: colors.border,
    },
    logoutLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    logoutCardText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.danger,
    },
  });
};
