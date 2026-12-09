import React, { useMemo, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { AppSearchBar } from '../../../components/AppSearchBar';
import { FilterPills } from '../../../components/FilterPills';
import { OrganizationItem, OrgStatus } from '../types';

interface OrganizationListScreenProps {
  organizations: OrganizationItem[];
  userName?: string;
  showJoinedToast?: boolean;
  onDismissToast?: () => void;
  onSelectOrganization: (org: OrganizationItem) => void;
  onOpenCreateOrg: () => void;
  onOpenJoinOrg: () => void;
  onOpenStatusModal: (org: OrganizationItem) => void;
  onOpenProfile: () => void;
  isLoading?: boolean;
  loadError?: string | null;
  onRetry?: () => void;
}

export function OrganizationListScreen({
  organizations,
  userName = 'Alex',
  showJoinedToast = false,
  onDismissToast,
  onSelectOrganization,
  onOpenCreateOrg,
  onOpenJoinOrg,
  onOpenStatusModal,
  onOpenProfile,
  isLoading = false,
  loadError,
  onRetry,
}: OrganizationListScreenProps) {
  const { colors, mode } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, mode), [colors, mode]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState<OrgStatus>('Active');

  const activeCount = organizations.filter((org) => org.status === 'Active').length;
  const inactiveCount = organizations.filter((org) => org.status === 'Inactive').length;

  const filteredOrgs = organizations.filter((org) => {
    const matchesTab = org.status === selectedTab;
    const matchesSearch =
      org.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      org.roleTitle.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesTab && matchesSearch;
  });

  return (
    <View style={styles.root}>
      {/* Curved Brand Hero Header */}
      <View style={styles.heroHeader}>
        <View style={styles.topHeader}>
          <View>
            <Text style={styles.welcomeEyebrow}>Your Workspaces</Text>
            <Text style={styles.welcomeText}>Welcome, {userName}!</Text>
          </View>

          <TouchableOpacity
            style={styles.profileAvatar}
            onPress={onOpenProfile}
            accessibilityRole="button"
            accessibilityLabel="User profile"
            activeOpacity={0.8}
          >
            <Svg width={20} height={20} viewBox="0 0 24 24">
              <Circle cx="12" cy="8" r="4" fill="none" stroke="#FFFFFF" strokeWidth={1.9} />
              <Path
                d="M5 19 C5 15.5, 8 13.5, 12 13.5 C16 13.5, 19 15.5, 19 19"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={1.9}
                strokeLinecap="round"
              />
            </Svg>
          </TouchableOpacity>
        </View>
      </View>

      {/* Search stays below the workspace heading for a clearer reading order. */}
      <View style={styles.floatingSearchWrap}>
        <AppSearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search organizations or roles..."
        />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {showJoinedToast && (
          <View style={styles.toastBanner}>
            <View style={styles.toastLeft}>
              <View style={styles.toastCheckCircle}>
                <Svg width={14} height={14} viewBox="0 0 20 20">
                  <Path
                    d="M4 10.5L8 14.5L16 6.5"
                    stroke="#FFFFFF"
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                </Svg>
              </View>
              <Text style={styles.toastTitle}>Successfully joined!</Text>
            </View>

            <TouchableOpacity onPress={onDismissToast} style={styles.toastCloseBtn} hitSlop={8}>
              <Text style={styles.toastCloseIcon}>✕</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Filter Pills */}
        <View style={styles.filterSection}>
          <Text style={styles.sectionTitle}>Your Organization</Text>
          <FilterPills
            horizontalPadding={20}
            selected={selectedTab}
            onSelect={setSelectedTab}
            items={[
              { id: 'Active', label: 'Active', count: activeCount },
              { id: 'Inactive', label: 'Inactive', count: inactiveCount },
            ]}
          />
        </View>

        <View style={styles.listContainer}>
          {isLoading ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>Loading organizations...</Text>
            </View>
          ) : loadError ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>Could not load organizations</Text>
              <Text style={styles.emptySubtitle}>{loadError}</Text>
              {onRetry && (
                <TouchableOpacity onPress={onRetry} style={styles.retryButton}>
                  <Text style={styles.retryButtonText}>Try again</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : filteredOrgs.length > 0 ? (
            filteredOrgs.map((org) => {
              const canManageStatus = org.role === 'Executive';
              const isInactive = org.status === 'Inactive';

              return (
                <TouchableOpacity
                  key={org.id}
                  style={[styles.card, isInactive && styles.inactiveCard]}
                  onPress={() => {
                    if (!isInactive) {
                      onSelectOrganization(org);
                    }
                  }}
                  activeOpacity={isInactive ? 1 : 0.88}
                  disabled={isInactive}
                >
                  <View style={styles.cardMain}>
                    <View style={[styles.avatarBox, { backgroundColor: org.avatarBg }]}>
                      {org.logoUrl ? (
                        <Image source={{ uri: org.logoUrl }} style={styles.avatarImage} />
                      ) : (
                        <Text style={[styles.avatarLetter, { color: org.avatarTextColor }]}>
                          {org.letter}
                        </Text>
                      )}
                    </View>

                    <View style={styles.cardInfo}>
                      <Text style={styles.cardName} numberOfLines={1}>{org.name}</Text>
                      <Text style={styles.cardRole}>{org.roleTitle}</Text>

                      <View style={styles.metaFooter}>
                        <View style={styles.metaRow}>
                          <Svg width={13} height={13} viewBox="0 0 20 20" style={styles.memberIcon}>
                            <Circle cx="8" cy="6" r="3" fill="none" stroke={colors.muted} strokeWidth={1.6} />
                            <Path d="M3 16 C3 13, 5 11, 8 11 C11 11, 13 13, 13 16" fill="none" stroke={colors.muted} strokeWidth={1.6} />
                            <Circle cx="15" cy="7" r="2.2" fill="none" stroke={colors.muted} strokeWidth={1.4} />
                            <Path d="M14 12 C15.5 12.5, 17 13.5, 17 15" fill="none" stroke={colors.muted} strokeWidth={1.4} />
                          </Svg>
                          <Text style={styles.memberCount}>{org.memberCount} members</Text>
                        </View>

                        {canManageStatus ? (
                          <TouchableOpacity
                            style={[styles.statusBadge, { backgroundColor: org.badgeBg }]}
                            onPress={() => onOpenStatusModal(org)}
                            activeOpacity={0.7}
                          >
                            <Text style={[styles.statusText, { color: org.badgeTextColor }]}>
                              {org.status} ›
                            </Text>
                          </TouchableOpacity>
                        ) : (
                          <View style={[styles.statusBadge, { backgroundColor: org.badgeBg }]}>
                            <Text style={[styles.statusText, { color: org.badgeTextColor }]}>
                              {org.status}
                            </Text>
                          </View>
                        )}
                      </View>

                      {isInactive && (
                        <Text style={styles.inactiveHint}>
                          Only an Executive can restore this organization.
                        </Text>
                      )}
                    </View>

                    {!isInactive && (
                      <View style={[styles.arrowCircle, { backgroundColor: colors.primarySoft }]}>
                        <Svg width={14} height={14} viewBox="0 0 20 20">
                          <Path
                            d="M7 4L13 10L7 16"
                            fill="none"
                            stroke={colors.primary}
                            strokeWidth={2.2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </Svg>
                      </View>
                    )}
                  </View>
                </TouchableOpacity>
              );
            })
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>
                {organizations.length === 0
                  ? 'No organizations yet'
                  : searchQuery
                    ? 'No organizations found'
                    : selectedTab === 'Active'
                      ? 'No active organizations'
                      : 'No inactive organizations'}
              </Text>

              <Text style={styles.emptySubtitle}>
                {organizations.length === 0
                  ? 'Create a new organization or join one with an invite code.'
                  : searchQuery
                    ? 'Try a different search term.'
                    : selectedTab === 'Active'
                      ? 'Your active organizations will appear here.'
                      : 'Archived organizations will appear here.'}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <View style={styles.bottomActions}>
          <TouchableOpacity style={styles.createBtn} onPress={onOpenCreateOrg} activeOpacity={0.85}>
            <Text style={styles.createBtnText}>Create organization</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.joinBtn} onPress={onOpenJoinOrg} activeOpacity={0.8}>
            <Svg width={16} height={16} viewBox="0 0 24 24" style={styles.joinIcon}>
              <Path d="M14 4H19C20.1 4 21 4.9 21 6V18C21 19.1 20.1 20 19 20H14" stroke={colors.primary} strokeWidth={2} strokeLinecap="round" fill="none" />
              <Path d="M10 16L14 12L10 8" stroke={colors.primary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <Path d="M3 12H14" stroke={colors.primary} strokeWidth={2} strokeLinecap="round" fill="none" />
            </Svg>
            <Text style={styles.joinBtnText}>Join organization</Text>
          </TouchableOpacity>
        </View>
      </View>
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
      paddingTop: 18,
      paddingBottom: 20,
      borderBottomLeftRadius: 22,
      borderBottomRightRadius: 22,
      overflow: 'hidden',
    },
    topHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    welcomeEyebrow: {
      fontSize: 12,
      fontWeight: '600',
      color: 'rgba(255,255,255,0.72)',
      marginBottom: 2,
    },
    welcomeText: {
      fontSize: 24,
      fontWeight: '800',
      color: '#FFFFFF',
      letterSpacing: -0.6,
    },
    profileAvatar: {
      width: 42,
      height: 42,
      borderRadius: 14,
      backgroundColor: 'rgba(255,255,255,0.16)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    floatingSearchWrap: {
      paddingHorizontal: 20,
      marginTop: 16,
      marginBottom: 4,
    },
    scroll: {
      flex: 1,
    },
    content: {
      paddingTop: 12,
      paddingBottom: 96,
    },
    toastBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.primarySoft,
      borderRadius: 16,
      paddingHorizontal: 14,
      paddingVertical: 12,
      marginHorizontal: 20,
      marginBottom: 16,
    },
    toastLeft: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    toastCheckCircle: {
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 10,
    },
    toastTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    toastCloseBtn: {
      padding: 4,
    },
    toastCloseIcon: {
      fontSize: 13,
      color: colors.muted,
    },
    filterSection: {
      marginBottom: 14,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 10,
      paddingHorizontal: 20,
      letterSpacing: -0.2,
    },
    listContainer: {
      paddingHorizontal: 20,
      gap: 10,
    },
    emptyState: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      paddingHorizontal: 22,
      paddingVertical: 32,
      shadowColor: colors.text,
      shadowOpacity: 0.04,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 1,
    },
    emptyTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '700',
      textAlign: 'center',
    },
    emptySubtitle: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 6,
      textAlign: 'center',
    },
    retryButton: {
      marginTop: 14,
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingHorizontal: 18,
      paddingVertical: 10,
    },
    retryButtonText: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '700',
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    inactiveCard: {
      opacity: 0.78,
    },
    cardMain: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    avatarBox: {
      width: 52,
      height: 52,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 14,
      overflow: 'hidden',
    },
    avatarImage: {
      width: 52,
      height: 52,
    },
    avatarLetter: {
      fontSize: 20,
      fontWeight: '800',
    },
    cardInfo: {
      flex: 1,
    },
    cardName: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      letterSpacing: -0.2,
      marginBottom: 3,
    },
    cardRole: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
      marginBottom: 8,
    },
    metaFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flexWrap: 'wrap',
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    memberIcon: {
      marginRight: 5,
    },
    memberCount: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
    },
    statusBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
    },
    statusText: {
      fontSize: 11,
      fontWeight: '700',
    },
    inactiveHint: {
      color: colors.muted,
      fontSize: 11,
      marginTop: 8,
    },
    arrowCircle: {
      width: 32,
      height: 32,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 10,
    },
    bottomBar: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: colors.surface,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 18,
      borderTopWidth: 1,
      borderTopColor: colors.borderSubtle,
    },
    bottomActions: {
      flexDirection: 'row',
      gap: 10,
    },
    createBtn: {
      flex: 1,
      height: 48,
      backgroundColor: colors.primary,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    createBtnText: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '700',
    },
    joinBtn: {
      flex: 1,
      height: 48,
      backgroundColor: colors.background,
      borderWidth: 1.2,
      borderColor: colors.border,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    joinIcon: {
      marginRight: 8,
    },
    joinBtnText: {
      color: colors.primary,
      fontSize: 13,
      fontWeight: '700',
    },
  });
};
