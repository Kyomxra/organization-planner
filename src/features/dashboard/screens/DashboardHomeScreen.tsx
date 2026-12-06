import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { TextStyle, ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { showMessage, showToast } from '../../auth/utils/feedback';
import { supabase } from '../../../lib/supabase';
import { useNotificationChanges } from '../../notifications/hooks/useNotificationChanges';
import { OrganizationBottomTabBar } from '../../../navigation/OrganizationBottomTabBar';

interface DashboardHomeScreenProps {
  organizationId: string;
  organizationName: string;
  role: 'Executive' | 'Coordinator' | 'Participant';
  onBackToOrgList: () => void;
  onOpenCalendar: () => void;
  onOpenDivisions: () => void;
  onOpenInvites: () => void;
  onOpenRundown: () => void;
  onOpenBudgeting: () => void;
  onOpenAddExpense: () => void;
  onOpenNotes: () => void;
  onOpenNotifications: () => void;
  onOpenTasks: () => void;
  onOpenAlbum: () => void;
  onOpenProfile: () => void;
}

export function DashboardHomeScreen({
  organizationId,
  organizationName,
  role,
  onBackToOrgList,
  onOpenCalendar,
  onOpenDivisions,
  onOpenInvites,
  onOpenRundown,
  onOpenBudgeting,
  onOpenAddExpense,
  onOpenNotes,
  onOpenNotifications,
  onOpenTasks,
  onOpenAlbum,
  onOpenProfile,
}: DashboardHomeScreenProps) {
  const { colors, mode } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, mode), [colors, mode]);
  const [nextActivity, setNextActivity] = useState<{ title: string; date: string } | null>(null);
  const [budgetSummary, setBudgetSummary] = useState({ income: 0, expenses: 0, pending: 0 });
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const refreshUnreadCount = async () => {
    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .is('read_at', null);
    if (!error) setUnreadNotifications(count ?? 0);
  };

  useNotificationChanges(organizationId, {
    onInsert: (row) => {
      void refreshUnreadCount();
      showToast('info', row.title, row.body);
    },
    onUpdate: () => { void refreshUnreadCount(); },
  });

  useEffect(() => {
    let active = true;
    const loadDashboardData = async () => {
      const now = new Date();
      const [eventResult, transactionResult, notificationResult] = await Promise.all([
        supabase
          .from('events')
          .select('title, start_at')
          .eq('organization_id', organizationId)
          .gte('start_at', now.toISOString())
          .order('start_at')
          .limit(1)
          .maybeSingle(),
        supabase
          .from('transactions')
          .select('type, amount, status')
          .eq('organization_id', organizationId),
        supabase
          .from('notifications')
          .select('id')
          .eq('organization_id', organizationId)
          .is('read_at', null),
      ]);

      if (!active) return;
      if (eventResult.error || transactionResult.error || notificationResult.error) {
        showMessage(
          'Could not load dashboard',
          eventResult.error?.message
            ?? transactionResult.error?.message
            ?? notificationResult.error?.message
            ?? 'Could not load organization data.',
        );
        return;
      }

      const allTransactions = transactionResult.data ?? [];
      setNextActivity(eventResult.data ? {
        title: eventResult.data.title,
        date: new Date(eventResult.data.start_at).toLocaleString(undefined, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }),
      } : null);
      setBudgetSummary({
        income: allTransactions
          .filter((item) => item.type === 'income' && item.status === 'approved')
          .reduce((sum, item) => sum + Number(item.amount), 0),
        expenses: allTransactions
          .filter((item) => item.type === 'expense' && item.status !== 'rejected')
          .reduce((sum, item) => sum + Number(item.amount), 0),
        pending: allTransactions.filter((item) => item.status === 'pending').length,
      });
      setUnreadNotifications(notificationResult.data?.length ?? 0);
    };

    void loadDashboardData().catch((error: unknown) => {
      if (active) {
        showMessage(
          'Could not load dashboard',
          error instanceof Error ? error.message : 'Could not connect to Supabase.',
        );
      }
    });
    return () => {
      active = false;
    };
  }, [organizationId]);

  const availableBudget = budgetSummary.income - budgetSummary.expenses;
  const spentPercentage = budgetSummary.income > 0
    ? Math.round((budgetSummary.expenses / budgetSummary.income) * 100)
    : 0;
  const money = (amount: number) => amount.toLocaleString('id-ID');

  const roleDisplay = role === 'Participant' ? 'Member' : role;
  const toolIconColor = '#DBEAFE';

  const handleQuickAccess = (name: 'Rundown' | 'Notes') => {
    if (name === 'Rundown') {
      onOpenRundown();
    } else {
      onOpenNotes();
    }
  };

  const quickActions = [
    {
      label: 'Rundown',
      onPress: () => handleQuickAccess('Rundown'),
      icon: (
        <Path
          d="M9 6H20M9 12H20M9 18H20M4 6V6.01M4 12V12.01M4 18V18.01"
          fill="none"
          stroke={toolIconColor}
          strokeWidth={2}
          strokeLinecap="round"
        />
      ),
    },
    {
      label: 'Notes',
      onPress: () => handleQuickAccess('Notes'),
      icon: (
        <>
          <Path
            d="M14 2H6C4.9 2 4 2.9 4 4V20C4 21.1 4.9 22 6 22H18C19.1 22 20 21.1 20 20V8L14 2Z"
            fill="none"
            stroke={toolIconColor}
            strokeWidth={1.9}
            strokeLinecap="round"
          />
          <Path d="M14 2V8H20M16 13H8M16 17H8M10 9H8" fill="none" stroke={toolIconColor} strokeWidth={1.9} strokeLinecap="round" />
        </>
      ),
    },
    {
      label: 'Tasks',
      onPress: onOpenTasks,
      icon: (
        <>
          <Rect x="4" y="3" width="16" height="18" rx="3" fill="none" stroke={toolIconColor} strokeWidth={1.9} />
          <Path d="M8 9L10.2 11.2L15.5 6.5M8 15H16" fill="none" stroke={toolIconColor} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
        </>
      ),
    },
    {
      label: 'Album',
      onPress: onOpenAlbum,
      icon: (
        <>
          <Rect x="3" y="4" width="18" height="16" rx="3" stroke={toolIconColor} strokeWidth={1.9} fill="none" />
          <Circle cx="8.5" cy="9.5" r="1.5" fill={toolIconColor} />
          <Path d="M21 15L16 10L5 20" stroke={toolIconColor} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      ),
    },
  ];

  const handleBudgetAction = (action: string) => {
    if (action === 'Add Expense') {
      onOpenAddExpense();
      return;
    }
    if (action === 'View Details' || action === 'Pending Transactions') {
      onOpenBudgeting();
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Curved Brand Hero Header */}
        <View style={styles.heroHeader}>
          <View style={styles.orbitDecor} pointerEvents="none">
            <Svg width={260} height={180} viewBox="0 0 260 180">
              <Circle cx="190" cy="82" r="52" fill="none" stroke={colors.primaryLight} strokeWidth={1.2} />
              <Circle cx="190" cy="82" r="78" fill="none" stroke={colors.primaryLight} strokeWidth={1.2} />
              <Path d="M92 137C121 62 193 19 268 27" fill="none" stroke={colors.primaryLight} strokeWidth={1.2} />
              <Path d="M125 162C151 101 207 67 259 66" fill="none" stroke={colors.primaryLight} strokeWidth={1.2} />
              <Circle cx="114" cy="101" r="2.5" fill={colors.primaryLight} />
              <Circle cx="247" cy="44" r="2" fill={colors.primaryLight} />
            </Svg>
          </View>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <TouchableOpacity onPress={onBackToOrgList} style={styles.backBtn} hitSlop={10} accessibilityLabel="All organizations">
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
              <View style={styles.headerCopy}>
                <View style={styles.eyebrowRow}>
                  <Text style={styles.welcomeSub}>Workspace</Text>
                  <View style={styles.rolePill}>
                    <Text style={styles.rolePillText}>{roleDisplay}</Text>
                  </View>
                </View>
                <Text style={styles.orgTitle} numberOfLines={1}>{organizationName}</Text>
              </View>
            </View>

            <View style={styles.headerActions}>
              {role === 'Executive' && (
                <TouchableOpacity style={styles.headerIconBtn} onPress={onOpenInvites} hitSlop={8} accessibilityLabel="Invite members">
                  <Svg width={18} height={18} viewBox="0 0 24 24">
                    <Circle cx="18" cy="5" r="3" fill="none" stroke="#FFFFFF" strokeWidth={1.9} />
                    <Circle cx="6" cy="12" r="3" fill="none" stroke="#FFFFFF" strokeWidth={1.9} />
                    <Circle cx="18" cy="19" r="3" fill="none" stroke="#FFFFFF" strokeWidth={1.9} />
                    <Path d="M8.59 13.51L15.42 17.49M15.41 6.51L8.59 10.49" stroke="#FFFFFF" strokeWidth={1.9} />
                  </Svg>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.headerIconBtn} onPress={onOpenNotifications} hitSlop={8} accessibilityLabel="Notifications">
                <Svg width={18} height={18} viewBox="0 0 24 24">
                  <Path
                    d="M18 8A6 6 0 0 0 6 8C6 15 3 17 3 17H21S18 15 18 8"
                    stroke="#FFFFFF"
                    strokeWidth={1.9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  <Path d="M13.73 21A2 2 0 0 1 10.27 21" stroke="#FFFFFF" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
                {unreadNotifications > 0 && <View style={styles.notifBadge} />}
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.agendaSection}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionHeading}>Next on the calendar</Text>
                <Text style={styles.sectionCaption}>Your organization's upcoming activity</Text>
              </View>
              <TouchableOpacity onPress={onOpenCalendar} hitSlop={8}>
                <Text style={styles.seeAllLink}>Calendar</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.agendaCard}
              onPress={onOpenCalendar}
              activeOpacity={0.82}
            >
              <View style={styles.agendaRail}>
                <View style={styles.agendaDot} />
                <View style={styles.agendaLine} />
              </View>
              <View style={styles.agendaCopy}>
                <Text style={styles.agendaLabel}>{nextActivity ? 'UP NEXT' : 'NO ACTIVITIES SCHEDULED'}</Text>
                <Text style={styles.agendaTitle} numberOfLines={2}>
                  {nextActivity?.title ?? 'Make room for your next team moment'}
                </Text>
                <Text style={styles.agendaDate} numberOfLines={1}>
                  {nextActivity?.date ?? 'Add an event to your organization calendar'}
                </Text>
              </View>
              <Svg width={16} height={16} viewBox="0 0 24 24">
                <Path d="M9 18L15 12L9 6" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </TouchableOpacity>
          </View>

          <View style={styles.toolsSection}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionHeading}>Workspace tools</Text>
                <Text style={styles.sectionCaption}>Go straight to what you need</Text>
              </View>
            </View>
            <View style={styles.quickAccessGrid}>
              {quickActions.map((action) => (
                <WorkspaceToolTile
                  key={action.label}
                  label={action.label}
                  icon={action.icon}
                  onPress={action.onPress}
                  tileStyle={styles.quickActionTile}
                  iconStyle={styles.quickActionIcon}
                  labelStyle={styles.quickActionLabel}
                />
              ))}
            </View>
          </View>

          {/* Budgeting Overview Section */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionHeading}>Financial Overview</Text>
            <TouchableOpacity onPress={() => handleBudgetAction('View Details')} hitSlop={8}>
              <Text style={styles.seeAllLink}>See details</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.budgetCard}>
            <View style={styles.budgetTopBand}>
              <View>
                <Text style={styles.budgetSubLabel}>Total Budget Available</Text>
                <Text style={styles.budgetAmount}>Rp{money(Math.max(availableBudget, 0))}</Text>
              </View>
              <View style={styles.walletIconCircle}>
                <Svg width={20} height={20} viewBox="0 0 24 24">
                  <Path
                    d="M20 7H4C2.9 7 2 7.9 2 9V19C2 20.1 2.9 21 4 21H20C21.1 21 22 20.1 22 19V9C22 7.9 21.1 7 20 7Z"
                    fill="none"
                    stroke={colors.primary}
                    strokeWidth={1.9}
                  />
                  <Path d="M16 3H8C6.9 3 6 3.9 6 5V7H18V5C18 3.9 17.1 3 16 3Z" stroke={colors.primary} strokeWidth={1.9} fill="none" />
                  <Circle cx="17" cy="14" r="1.5" fill={colors.primary} />
                </Svg>
              </View>
            </View>

            {/* Revenue & Expenditures Mini Cards */}
            <View style={styles.statsRow}>
              <View style={[styles.statPillCard, { backgroundColor: colors.successSoft }]}>
                <Text style={styles.statLabel}>Revenue</Text>
                <Text style={[styles.statAmount, { color: colors.success }]}>+ Rp{money(budgetSummary.income)}</Text>
              </View>
              <View style={[styles.statPillCard, { backgroundColor: colors.dangerSoft }]}>
                <Text style={styles.statLabel}>Expenditures</Text>
                <Text style={[styles.statAmount, { color: colors.danger }]}>- Rp{money(budgetSummary.expenses)}</Text>
              </View>
            </View>

            {/* Progress Bar */}
            <View style={styles.progressRow}>
              <Text style={styles.progressLabel}>Budget Spent</Text>
              <Text style={styles.progressPercentage}>{spentPercentage}%</Text>
            </View>
            <View style={styles.progressBarTrack}>
              <View style={[styles.progressBarFill, { width: `${Math.min(spentPercentage, 100)}%` }]} />
            </View>

            {/* Action Buttons Row */}
            <View style={styles.budgetBtnRow}>
              <TouchableOpacity
                style={styles.viewDetailsBtn}
                onPress={() => handleBudgetAction('View Details')}
                activeOpacity={0.8}
              >
                <Text style={styles.viewDetailsBtnText}>View Details</Text>
              </TouchableOpacity>

              {role !== 'Participant' && (
                <TouchableOpacity
                  style={styles.addReceiptBtn}
                  onPress={() => handleBudgetAction('Add Expense')}
                  activeOpacity={0.85}
                >
                  <Svg width={15} height={15} viewBox="0 0 20 20" style={styles.receiptIcon}>
                    <Path d="M10 4V16M4 10H16" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" />
                  </Svg>
                  <Text style={styles.addReceiptBtnText}>Add Expense</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Pending Verification Notice */}
            <TouchableOpacity
              style={styles.pendingNotice}
              onPress={() => handleBudgetAction('Pending Transactions')}
              activeOpacity={0.75}
            >
              <Svg width={15} height={15} viewBox="0 0 24 24" style={styles.warningIcon}>
                <Circle cx="12" cy="12" r="10" stroke={colors.warning} strokeWidth={2} fill="none" />
                <Path d="M12 8V12M12 16H12.01" stroke={colors.warning} strokeWidth={2.4} strokeLinecap="round" />
              </Svg>
              <Text style={styles.pendingText}>
                {budgetSummary.pending
                  ? `${budgetSummary.pending} transaction${budgetSummary.pending === 1 ? '' : 's'} pending review`
                  : 'No transactions pending review'}
              </Text>
              <Text style={styles.pendingChevron}>›</Text>
            </TouchableOpacity>
          </View>

        </View>
      </ScrollView>

      <OrganizationBottomTabBar
        activeTab="home"
        onSelect={(tab) => {
          if (tab === 'calendar') onOpenCalendar();
          else if (tab === 'divisions') onOpenDivisions();
          else if (tab === 'profile') onOpenProfile();
        }}
      />
    </View>
  );
}

interface WorkspaceToolTileProps {
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
  tileStyle: ViewStyle;
  iconStyle: ViewStyle;
  labelStyle: TextStyle;
}

function WorkspaceToolTile({
  label,
  icon,
  onPress,
  tileStyle,
  iconStyle,
  labelStyle,
}: WorkspaceToolTileProps) {
  const hoverProgress = useRef(new Animated.Value(0)).current;
  const translateX = hoverProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -6],
  });
  const translateY = hoverProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 5],
  });

  const animateIcon = (toValue: number) => {
    Animated.spring(hoverProgress, {
      toValue,
      speed: 20,
      bounciness: 3,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  return (
    <Pressable
      style={tileStyle}
      onPress={onPress}
      onHoverIn={() => animateIcon(1)}
      onHoverOut={() => animateIcon(0)}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Animated.View
        style={[
          iconStyle,
          { transform: [{ translateX }, { translateY }, { rotate: '-14deg' }] },
        ]}
        pointerEvents="none"
      >
        <Svg width={76} height={76} viewBox="0 0 24 24">
          {icon}
        </Svg>
      </Animated.View>
      <Text style={labelStyle}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors, mode: 'light' | 'dark') => {
  const heroBg = mode === 'dark' ? '#0F1E42' : colors.primaryDark;
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingBottom: 28,
    },
    heroHeader: {
      backgroundColor: heroBg,
      paddingHorizontal: 20,
      paddingTop: 18,
      paddingBottom: 22,
      borderBottomLeftRadius: 22,
      borderBottomRightRadius: 22,
      overflow: 'hidden',
      position: 'relative',
    },
    orbitDecor: {
      position: 'absolute',
      right: -52,
      top: -62,
      opacity: 0.12,
    },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginRight: 10,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: 'rgba(255,255,255,0.14)',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    headerCopy: {
      flex: 1,
    },
    eyebrowRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 2,
    },
    welcomeSub: {
      fontSize: 12,
      color: 'rgba(255,255,255,0.72)',
      fontWeight: '500',
    },
    rolePill: {
      backgroundColor: 'rgba(255,255,255,0.16)',
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 8,
    },
    rolePillText: {
      fontSize: 10,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    orgTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: '#FFFFFF',
      letterSpacing: -0.4,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    headerIconBtn: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: 'rgba(255,255,255,0.14)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    notifBadge: {
      position: 'absolute',
      top: 9,
      right: 10,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.dangerLight,
      borderWidth: 1.5,
      borderColor: heroBg,
    },
    body: {
      paddingHorizontal: 20,
      paddingTop: 22,
    },
    agendaSection: {
      marginBottom: 26,
    },
    agendaCard: {
      flexDirection: 'row',
      alignItems: 'stretch',
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      borderLeftWidth: 3,
      borderLeftColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 15,
    },
    agendaRail: {
      width: 12,
      alignItems: 'center',
      marginRight: 12,
    },
    agendaDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.primary,
      marginTop: 3,
    },
    agendaLine: {
      width: 2,
      flex: 1,
      backgroundColor: colors.primaryMuted,
      marginTop: 5,
    },
    agendaCopy: {
      flex: 1,
      marginRight: 12,
    },
    agendaLabel: {
      color: colors.primary,
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.8,
    },
    agendaTitle: {
      color: colors.text,
      fontSize: 15,
      fontWeight: '700',
      lineHeight: 21,
      marginTop: 5,
    },
    agendaDate: {
      color: colors.muted,
      fontSize: 12,
      marginTop: 5,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    sectionHeading: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      letterSpacing: -0.2,
    },
    sectionCaption: {
      fontSize: 12,
      color: colors.muted,
      marginTop: 3,
    },
    seeAllLink: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.primary,
    },
    toolsSection: {
      marginTop: 26,
      marginBottom: 24,
    },
    quickAccessGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    quickActionIcon: {
      position: 'absolute',
      top: -12,
      right: -12,
      opacity: 0.58,
    },
    quickActionTile: {
      width: '48%',
      minHeight: 112,
      justifyContent: 'flex-end',
      overflow: 'hidden',
      position: 'relative',
      backgroundColor: '#2563EB',
      borderRadius: 14,
      borderWidth: 1,
      borderColor: mode === 'dark' ? '#3B82F6' : colors.primaryLight,
      padding: 14,
    },
    quickActionLabel: {
      fontSize: 14,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    budgetCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.border,
    },
    budgetTopBand: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 16,
    },
    walletIconCircle: {
      width: 42,
      height: 42,
      borderRadius: 13,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    budgetSubLabel: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
      marginBottom: 4,
    },
    budgetAmount: {
      fontSize: 26,
      fontWeight: '800',
      color: colors.text,
      letterSpacing: -0.6,
    },
    statsRow: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 16,
    },
    statPillCard: {
      flex: 1,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    statLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.muted,
      marginBottom: 3,
    },
    statAmount: {
      fontSize: 13,
      fontWeight: '700',
    },
    progressRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 7,
    },
    progressLabel: {
      fontSize: 12,
      fontWeight: '500',
      color: colors.muted,
    },
    progressPercentage: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primary,
    },
    progressBarTrack: {
      width: '100%',
      height: 7,
      borderRadius: 4,
      backgroundColor: colors.surfaceSubtle,
      overflow: 'hidden',
      marginBottom: 18,
    },
    progressBarFill: {
      height: '100%',
      borderRadius: 4,
      backgroundColor: colors.primary,
    },
    budgetBtnRow: {
      flexDirection: 'row',
      gap: 10,
      marginBottom: 14,
    },
    viewDetailsBtn: {
      flex: 1,
      height: 46,
      borderRadius: 14,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    viewDetailsBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primary,
    },
    addReceiptBtn: {
      flex: 1.2,
      flexDirection: 'row',
      height: 46,
      borderRadius: 14,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.primary,
      shadowOpacity: 0.25,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 3,
    },
    receiptIcon: {
      marginRight: 6,
    },
    addReceiptBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    pendingNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.warningSoft,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 11,
    },
    warningIcon: {
      marginRight: 8,
    },
    pendingText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: colors.warningText,
    },
    pendingChevron: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.warningText,
      marginLeft: 4,
    },
  });
};
