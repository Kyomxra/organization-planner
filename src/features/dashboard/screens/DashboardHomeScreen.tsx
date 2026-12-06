import React, { useEffect, useState } from 'react';
import { useMemo } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { typography } from '../../../theme/typography';
import { riseIn, useSpringPill } from '../../../theme/motion';
import { showMessage, showToast } from '../../auth/utils/feedback';
import { supabase } from '../../../lib/supabase';
import { useNotificationChanges } from '../../notifications/hooks/useNotificationChanges';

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
}: DashboardHomeScreenProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [activeTab, setActiveTab] = useState<'home' | 'calendar' | 'divisions'>('home');
  const [nextActivity, setNextActivity] = useState<{ title: string; date: string } | null>(null);
  const [budgetSummary, setBudgetSummary] = useState({ income: 0, expenses: 0, pending: 0 });
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const activityRise = useSharedValue(0);
  const toolsRise = useSharedValue(0);
  const budgetRise = useSharedValue(0);
  const activityStyle = useAnimatedStyle(() => ({
    opacity: activityRise.value,
    transform: [{ translateY: (1 - activityRise.value) * 12 }],
  }));
  const toolsStyle = useAnimatedStyle(() => ({
    opacity: toolsRise.value,
    transform: [{ translateY: (1 - toolsRise.value) * 12 }],
  }));
  const budgetStyle = useAnimatedStyle(() => ({
    opacity: budgetRise.value,
    transform: [{ translateY: (1 - budgetRise.value) * 12 }],
  }));
  const tabIndex = activeTab === 'calendar' ? 1 : activeTab === 'divisions' ? 2 : 0;
  const pill = useSpringPill(tabIndex, 3);

  useEffect(() => {
    riseIn(activityRise, 40);
    riseIn(toolsRise, 140);
    riseIn(budgetRise, 240);
  }, [activityRise, toolsRise, budgetRise]);

  
  // Keep the unread badge live: recount whenever a notification arrives or is read.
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

  const handleQuickAccess = (name: 'Rundown' | 'Notes') => {
    if (name === 'Rundown') {
      onOpenRundown();
    } else {
      onOpenNotes();
    }
  };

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
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={onBackToOrgList} style={styles.backBtn} hitSlop={10}>
            <Svg width={20} height={20} viewBox="0 0 24 24">
              <Path
                d="M15 18L9 12L15 6"
                fill="none"
                stroke={colors.text}
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </TouchableOpacity>
          <View>
            <Text style={styles.welcomeSub}>Welcome back,</Text>
            <Text style={styles.orgTitle}>{organizationName}</Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          {role === 'Executive' && <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={onOpenInvites}
            hitSlop={8}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24">
              <Circle cx="18" cy="5" r="3" fill="none" stroke={colors.text} strokeWidth={1.8} />
              <Circle cx="6" cy="12" r="3" fill="none" stroke={colors.text} strokeWidth={1.8} />
              <Circle cx="18" cy="19" r="3" fill="none" stroke={colors.text} strokeWidth={1.8} />
              <Path d="M8.59 13.51L15.42 17.49M15.41 6.51L8.59 10.49" stroke={colors.text} strokeWidth={1.8} />
            </Svg>
          </TouchableOpacity>}
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={onOpenNotifications}
            hitSlop={8}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24">
              <Path
                d="M18 8A6 6 0 0 0 6 8C6 15 3 17 3 17H21S18 15 18 8"
                stroke={colors.text}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              <Path
                d="M13.73 21A2 2 0 0 1 10.27 21"
                stroke={colors.text}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
            {unreadNotifications > 0 && <View style={styles.notifBadge} />}
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Next activity */}
        <Animated.View style={activityStyle}>
        <View style={styles.reminderCard}>
          <View style={styles.reminderTop}>
            <View>
              <Text style={styles.reminderKind}>Next event</Text>
              <Text style={styles.reminderDate}>
                {nextActivity?.date ?? 'Nothing scheduled yet'}
              </Text>
            </View>
            <View style={styles.statusBadge}>
              <Text style={styles.statusBadgeText}>
                {budgetSummary.pending > 0 ? 'Needs action' : nextActivity ? 'Coming up' : 'Open'}
              </Text>
            </View>
          </View>
          <Text style={styles.reminderTitle}>
            {nextActivity?.title ?? 'No upcoming activities'}
          </Text>
          <Text style={styles.reminderHint}>
            {nextActivity ? 'Opens from Calendar when you are ready.' : 'Add an event in Calendar and it will show here.'}
          </Text>
          <View style={styles.decorCircle1} />
        </View>
        </Animated.View>

        <Animated.View style={toolsStyle}>
        <Text style={styles.sectionHeading}>Around the organization</Text>
        <View style={styles.quickAccessGrid}>
          <TouchableOpacity style={styles.quickAccessItem} onPress={() => handleQuickAccess('Rundown')} activeOpacity={0.75}>
            <View style={[styles.iconCircle, { backgroundColor: colors.primarySoft }]}>
              <Svg width={22} height={22} viewBox="0 0 24 24">
                <Path d="M9 6H20M9 12H20M9 18H20M4 6V6.01M4 12V12.01M4 18V18.01" stroke={colors.primary} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </View>
            <View style={styles.quickCopy}>
              <Text style={styles.quickAccessLabel}>Rundown</Text>
              <Text style={styles.quickAccessHint}>The running order</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickAccessItem} onPress={() => handleQuickAccess('Notes')} activeOpacity={0.75}>
            <View style={[styles.iconCircle, { backgroundColor: colors.accentSoft }]}>
              <Svg width={22} height={22} viewBox="0 0 24 24">
                <Path d="M14 2H6C4.9 2 4 2.9 4 4V20C4 21.1 4.9 22 6 22H18C19.1 22 20 21.1 20 20V8L14 2Z" fill="none" stroke={colors.secondaryDark} strokeWidth={1.8} strokeLinecap="round" />
                <Path d="M14 2V8H20M16 13H8M16 17H8M10 9H8" stroke={colors.secondaryDark} strokeWidth={1.8} strokeLinecap="round" />
              </Svg>
            </View>
            <View style={styles.quickCopy}>
              <Text style={styles.quickAccessLabel}>Notes</Text>
              <Text style={styles.quickAccessHint}>Shared writing</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickAccessItem} onPress={onOpenTasks} activeOpacity={0.75}>
            <View style={[styles.iconCircle, { backgroundColor: colors.highlight }]}>
              <Svg width={22} height={22} viewBox="0 0 24 24">
                <Rect x="4" y="3" width="16" height="18" rx="2" fill="none" stroke={colors.text} strokeWidth={1.8} />
                <Path d="M8 8H16M8 12H16M8 16H13" stroke={colors.text} strokeWidth={1.8} strokeLinecap="round" />
              </Svg>
            </View>
            <View style={styles.quickCopy}>
              <Text style={styles.quickAccessLabel}>Tasks</Text>
              <Text style={styles.quickAccessHint}>Who is doing what</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.quickAccessItem, styles.quickAccessItemLast]} onPress={onOpenAlbum} activeOpacity={0.75}>
            <View style={[styles.iconCircle, { backgroundColor: colors.accentSoft }]}>
              <Svg width={22} height={22} viewBox="0 0 24 24">
                <Rect x="3" y="4" width="18" height="16" rx="2" stroke={colors.secondaryDark} strokeWidth={1.8} fill="none" />
                <Circle cx="8.5" cy="9" r="1.5" fill={colors.secondaryDark} />
                <Path d="M21 15L16 10L5 20" stroke={colors.secondaryDark} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </Svg>
            </View>
            <View style={styles.quickCopy}>
              <Text style={styles.quickAccessLabel}>Album</Text>
              <Text style={styles.quickAccessHint}>Photos and files</Text>
            </View>
          </TouchableOpacity>
        </View>
        </Animated.View>

        <Animated.View style={budgetStyle}>
        <View style={styles.budgetCard}>
          {/* Header Row */}
          <View style={styles.budgetHeader}>
            <View style={styles.budgetHeaderLeft}>
              <View style={styles.walletIconCircle}>
                <Svg width={16} height={16} viewBox="0 0 24 24">
                  <Path
                    d="M20 7H4C2.9 7 2 7.9 2 9V19C2 20.1 2.9 21 4 21H20C21.1 21 22 20.1 22 19V9C22 7.9 21.1 7 20 7Z"
                    fill="none"
                    stroke={colors.primary}
                    strokeWidth={1.8}
                  />
                  <Path d="M16 3H8C6.9 3 6 3.9 6 5V7H18V5C18 3.9 17.1 3 16 3Z" stroke={colors.primary} strokeWidth={1.8} fill="none" />
                  <Circle cx="17" cy="14" r="1.5" fill={colors.primary} />
                </Svg>
              </View>
              <Text style={styles.budgetTitle}>Budgeting</Text>
            </View>
          </View>

          {/* Amount */}
          <Text style={styles.budgetSubLabel}>Total Budget Available</Text>
          <Text style={styles.budgetAmount}>Rp{money(Math.max(availableBudget, 0))}</Text>

          {/* Revenue & Expenditures Row */}
          <View style={styles.statsRow}>
            <View>
              <Text style={styles.statLabel}>Revenue</Text>
              <Text style={styles.revenueText}>+ Rp{money(budgetSummary.income)}</Text>
            </View>
            <View>
              <Text style={styles.statLabel}>Expenditures</Text>
              <Text style={styles.expenditureText}>- Rp{money(budgetSummary.expenses)}</Text>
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

            {role !== 'Participant' && <TouchableOpacity
              style={styles.addReceiptBtn}
              onPress={() => handleBudgetAction('Add Expense')}
              activeOpacity={0.85}
            >
              <Svg width={14} height={14} viewBox="0 0 20 20" style={styles.receiptIcon}>
                <Path d="M10 4V16M4 10H16" stroke={colors.surface} strokeWidth={2.4} strokeLinecap="round" />
              </Svg>
              <Text style={styles.addReceiptBtnText}>Add Expense</Text>
            </TouchableOpacity>}
          </View>

          {/* Pending Verification Notice */}
          <TouchableOpacity
            style={styles.pendingNotice}
            onPress={() => handleBudgetAction('Pending Transactions')}
            activeOpacity={0.75}
          >
            <Svg width={14} height={14} viewBox="0 0 24 24" style={styles.warningIcon}>
              <Circle cx="12" cy="12" r="10" stroke={colors.highlightText} strokeWidth={2} fill="none" />
              <Path d="M12 8V12M12 16H12.01" stroke={colors.highlightText} strokeWidth={2.4} strokeLinecap="round" />
            </Svg>
            <Text style={styles.pendingText}>
              {budgetSummary.pending
                ? `${budgetSummary.pending} transaction${budgetSummary.pending === 1 ? '' : 's'} pending review`
                : 'No transactions pending review'}
            </Text>
            <Text style={styles.pendingChevron}>&gt;</Text>
          </TouchableOpacity>
        </View>
        </Animated.View>
      </ScrollView>

      {/* Bottom Tab Bar */}
      <View style={styles.tabBar}>
        <View style={styles.tabTrack} onLayout={pill.onLayout}>
        <Animated.View pointerEvents="none" style={[styles.tabPill, { backgroundColor: colors.primarySoft }, pill.style]} />
        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => setActiveTab('home')}
          activeOpacity={0.7}
        >
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <Path
              d="M3 10.5L12 3L21 10.5V20C21 20.6 20.6 21 20 21H4C3.4 21 3 20.6 3 20V10.5Z"
              fill={activeTab === 'home' ? colors.text : 'none'}
              stroke={activeTab === 'home' ? colors.text : colors.muted}
              strokeWidth={1.8}
              strokeLinejoin="round"
            />
            <Path d="M9 21V12H15V21" fill={colors.surface} stroke={activeTab === 'home' ? colors.text : colors.muted} strokeWidth={1.8} />
          </Svg>
          <Text style={[styles.tabLabel, activeTab === 'home' && styles.tabLabelActive]}>Home</Text>
        </TouchableOpacity>

        {/* Calendar Tab */}
        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => {
            setActiveTab('calendar');
            onOpenCalendar();
          }}
          activeOpacity={0.7}
        >
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <Rect x="3" y="4" width="18" height="18" rx="3" stroke={colors.muted} strokeWidth={1.8} fill="none" />
            <Path d="M16 2V6M8 2V6M3 10H21" stroke={colors.muted} strokeWidth={1.8} strokeLinecap="round" />
          </Svg>
          <Text style={styles.tabLabel}>Calendar</Text>
        </TouchableOpacity>

        {/* Divisions Tab */}
        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => {
            setActiveTab('divisions');
            onOpenDivisions();
          }}
          activeOpacity={0.7}
        >
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <Circle cx="9" cy="7" r="4" stroke={colors.muted} strokeWidth={1.8} fill="none" />
            <Path d="M2 19C2 15.5 5 13.5 9 13.5C13 13.5 16 15.5 16 19" stroke={colors.muted} strokeWidth={1.8} fill="none" strokeLinecap="round" />
            <Circle cx="18" cy="8" r="3" stroke={colors.muted} strokeWidth={1.6} fill="none" />
            <Path d="M17 14C19 14.5 21 15.5 21 18" stroke={colors.muted} strokeWidth={1.6} fill="none" strokeLinecap="round" />
          </Svg>
          <Text style={styles.tabLabel}>Divisions</Text>
        </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    backgroundColor: colors.background,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  welcomeSub: {
    fontSize: 12,
    color: colors.muted,
    fontWeight: '600',
  },
  orgTitle: {
    ...typography.h2,
    color: colors.text,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadge: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.error500,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 100,
  },
  reminderCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 28,
  },
  reminderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  reminderKind: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  statusBadge: {
    backgroundColor: colors.highlight,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statusBadgeText: {
    color: colors.highlightText,
    fontSize: 13,
    fontWeight: '700',
  },
  reminderTitle: {
    ...typography.h2,
    color: colors.text,
    marginBottom: 8,
  },
  reminderDate: {
    color: colors.muted,
    fontSize: 14,
    marginTop: 4,
  },
  reminderHint: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  decorCircle1: {
    position: 'absolute',
    right: -36,
    bottom: -48,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.highlight,
    opacity: 0.7,
  },
  sectionHeading: {
    ...typography.h3,
    color: colors.text,
    marginBottom: 12,
  },
  quickAccessGrid: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 28,
    overflow: 'hidden',
  },
  quickAccessItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  quickAccessItemLast: {
    borderBottomWidth: 0,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  quickCopy: { flex: 1 },
  quickAccessLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  quickAccessHint: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
  },
  disabledQuickAccessIcon: {
    backgroundColor: colors.surfaceSubtle,
  },
  disabledQuickAccessLabel: {
    color: colors.muted,
  },
  budgetCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  budgetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  budgetHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  walletIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: colors.warning100,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  budgetTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text,
  },
  budgetSubLabel: {
    fontSize: 11,
    color: colors.muted,
    marginBottom: 2,
  },
  budgetAmount: {
    fontSize: 23,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.5,
    marginBottom: 14,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.background,
  },
  statLabel: {
    fontSize: 11,
    color: colors.muted,
    marginBottom: 2,
  },
  revenueText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.success500,
  },
  expenditureText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.error500,
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 11,
    color: colors.muted,
  },
  progressPercentage: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.primary,
  },
  progressBarTrack: {
    width: '100%',
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.primarySoft,
    overflow: 'hidden',
    marginBottom: 16,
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
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewDetailsBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.primary,
  },
  addReceiptBtn: {
    flex: 1.2,
    flexDirection: 'row',
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptIcon: {
    marginRight: 6,
  },
  addReceiptBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.surface,
  },
  pendingNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.highlight,
    borderRadius: 16,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  warningIcon: {
    marginRight: 8,
  },
  pendingText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: colors.highlightText,
  },
  pendingChevron: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.highlightText,
    marginLeft: 4,
  },
  tabBar: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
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
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
    marginTop: 3,
  },
  tabLabelActive: {
    color: colors.text,
    fontWeight: '700',
  },
});