import React, { useCallback, useEffect, useState } from 'react';
import { useMemo } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { showMessage, showToast } from '../../auth/utils/feedback';
import {
  ExpenseItem,
  IncomeItem,
  ReceiptDetail,
  ReceiptDraft,
  ReceiptMember,
} from '../types';
import { TransactionDetailsModal } from '../components/TransactionDetailsModal';
import { AddRevenueModal } from '../components/AddRevenueModal';
import { AddExpenseModal } from '../components/AddExpenseModal';
import { ReceiptReviewModal } from '../components/ReceiptReviewModal';
import { supabase } from '../../../lib/supabase';
import { isValidLocalDate } from '../../../lib/date';
import { computeParticipantShares } from '../utils/receiptMath';

interface BudgetingScreenProps {
  organizationId: string;
  onBack: () => void;
  openAddExpense?: boolean;
  canAddRevenue?: boolean;
  canAddExpense?: boolean;
  canReviewTransactions?: boolean;
}

function displayDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });
}

function formatAmount(amount: number): string {
  return amount.toLocaleString('id-ID');
}

function getCalendarDays(year: number, month: number): Array<number | null> {
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days: Array<number | null> = Array(firstDayOffset).fill(null);
  for (let day = 1; day <= daysInMonth; day += 1) days.push(day);
  while (days.length % 7 !== 0) days.push(null);
  return days;
}

function toLocalDateString(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

type OrganizationMemberRow = {
  user_id: string;
  status: string;
};

type ProfileRow = {
  id: string;
  full_name: string;
  email: string | null;
};

export function BudgetingScreen({
  organizationId,
  onBack,
  openAddExpense = false,
  canAddRevenue = true,
  canAddExpense = true,
  canReviewTransactions = true,
}: BudgetingScreenProps) {
  const { colors, mode } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, mode), [colors, mode]);
  const [incomes, setIncomes] = useState<IncomeItem[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [datePickerTarget, setDatePickerTarget] = useState<'from' | 'to' | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [isLoading, setIsLoading] = useState(true);
  const [isReceiptModalVisible, setIsReceiptModalVisible] = useState(false);
  const [isAddRevenueModalVisible, setIsAddRevenueModalVisible] = useState(false);
  const [isAddExpenseModalVisible, setIsAddExpenseModalVisible] = useState(openAddExpense && canAddExpense);
  const [selectedExpense, setSelectedExpense] = useState<ExpenseItem | null>(null);
  const [receiptMembers, setReceiptMembers] = useState<ReceiptMember[]>([]);
  const [receiptDraft, setReceiptDraft] = useState<ReceiptDraft | null>(null);
  const [isReceiptReviewVisible, setIsReceiptReviewVisible] = useState(false);
  const [receiptDetail, setReceiptDetail] = useState<ReceiptDetail | null>(null);
  const [isLoadingReceiptDetail, setIsLoadingReceiptDetail] = useState(false);

  useEffect(() => {
    setIsAddExpenseModalVisible(openAddExpense && canAddExpense);
  }, [canAddExpense, openAddExpense]);

  const loadTransactions = useCallback(async () => {
    setIsLoading(true);
    let query = supabase
      .from('transactions')
      .select('id, type, amount, occurred_on, source_or_category, description, status, receipt_path')
      .eq('organization_id', organizationId)
      .order('occurred_on', { ascending: false });

    if (appliedFromDate) query = query.gte('occurred_on', appliedFromDate);
    if (appliedToDate) query = query.lte('occurred_on', appliedToDate);

    const { data, error } = await query;

    if (error) {
      showMessage('Could not load transactions', error.message);
      setIsLoading(false);
      return;
    }

    const { data: receiptRows, error: receiptError } = await supabase
      .from('receipts')
      .select('transaction_id')
      .eq('organization_id', organizationId);

    if (receiptError) {
      showMessage('Could not load receipts', receiptError.message);
      setIsLoading(false);
      return;
    }

    const scannedTransactionIds = new Set(
      (receiptRows ?? []).map((row) => row.transaction_id as string),
    );

    const incomeRows = (data ?? []).filter((row) => row.type === 'income');
    const expenseRows = (data ?? []).filter((row) => row.type === 'expense');
    setIncomes(incomeRows.map((row, index) => ({
      id: row.id,
      no: index + 1,
      date: displayDate(row.occurred_on),
      from: row.source_or_category,
      total: formatAmount(Number(row.amount)),
      numericTotal: Number(row.amount),
      description: row.description,
    })));
    setExpenses(expenseRows.map((row, index) => ({
      id: row.id,
      no: index + 1,
      date: displayDate(row.occurred_on),
      typeOfCost: row.source_or_category,
      description: row.description,
      total: formatAmount(Number(row.amount)),
      numericTotal: Number(row.amount),
      hasReceipt: scannedTransactionIds.has(row.id as string),
      status: row.status.toUpperCase() as ExpenseItem['status'],
    })));
    setIsLoading(false);
  }, [appliedFromDate, appliedToDate, organizationId]);

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions]);

  useEffect(() => {
    let active = true;
    const loadMembers = async () => {
      const { data: memberData, error: memberError } = await supabase
        .from('organization_members')
        .select('user_id, status')
        .eq('organization_id', organizationId)
        .eq('status', 'active');

      if (!active) return;
      if (memberError) {
        showMessage('Could not load members', memberError.message);
        return;
      }

      const members = (memberData ?? []) as unknown as OrganizationMemberRow[];
      const userIds = members.map((member) => member.user_id);
      const { data: profiles, error: profilesError } = userIds.length
        ? await supabase.from('profiles').select('id, full_name, email').in('id', userIds)
        : { data: [], error: null };

      if (!active) return;
      if (profilesError) {
        showMessage('Could not load member names', profilesError.message);
        return;
      }

      const profileRows = (profiles ?? []) as unknown as ProfileRow[];
      const nameById = new Map(
        profileRows.map((profile) => [
          profile.id,
          profile.full_name?.trim() || profile.email || 'Member',
        ]),
      );

      setReceiptMembers(
        userIds.map((userId) => ({
          userId,
          name: nameById.get(userId) ?? 'Member',
        })),
      );
    };
    void loadMembers();
    return () => {
      active = false;
    };
  }, [organizationId]);

  const subtotalIncome = incomes.reduce((acc, curr) => acc + curr.numericTotal, 0);
  const subtotalExpense = expenses
    .filter((item) => item.status !== 'REJECTED')
    .reduce((acc, curr) => acc + curr.numericTotal, 0);
  const pendingExpenses = expenses.filter((item) => item.status === 'PENDING');
  const availableBudget = subtotalIncome - subtotalExpense;
  const budgetSpentPercentage = subtotalIncome > 0
    ? Math.round((subtotalExpense / subtotalIncome) * 100)
    : 0;

  const loadReceiptDetail = useCallback(async (transactionId: string) => {
    setIsLoadingReceiptDetail(true);
    setReceiptDetail(null);

    const { data: receiptRow, error: receiptError } = await supabase
      .from('receipts')
      .select('id, transaction_id, merchant, occurred_on, subtotal, tax, service_charge, grand_total')
      .eq('organization_id', organizationId)
      .eq('transaction_id', transactionId)
      .maybeSingle();

    if (receiptError || !receiptRow) {
      setIsLoadingReceiptDetail(false);
      return;
    }

    const receiptId = receiptRow.id as string;

    const { data: itemRows, error: itemsError } = await supabase
      .from('receipt_items')
      .select('id, name, quantity, unit_price, line_total, sort_order')
      .eq('organization_id', organizationId)
      .eq('receipt_id', receiptId)
      .order('sort_order', { ascending: true });

    if (itemsError) {
      showToast('error', 'Could not load receipt', itemsError.message);
      setIsLoadingReceiptDetail(false);
      return;
    }

    const itemIds = (itemRows ?? []).map((row) => row.id as string);

    const [
      { data: assignmentRows, error: assignmentsError },
      { data: shareRows, error: sharesError },
    ] = await Promise.all([
      itemIds.length
        ? await supabase
          .from('receipt_item_assignments')
          .select('receipt_item_id, user_id')
          .eq('organization_id', organizationId)
          .in('receipt_item_id', itemIds)
        : { data: [], error: null },
      supabase
        .from('receipt_participant_shares')
        .select('user_id, items_subtotal, tax_share, service_share, total_share')
        .eq('organization_id', organizationId)
        .eq('receipt_id', receiptId),
    ]);

    if (assignmentsError || sharesError) {
      showToast(
        'error',
        'Could not load receipt',
        assignmentsError?.message ?? sharesError?.message ?? 'Try again.',
      );
      setIsLoadingReceiptDetail(false);
      return;
    }

    const assignmentsByItem = new Map<string, string[]>();
    for (const row of assignmentRows ?? []) {
      const itemId = row.receipt_item_id as string;
      const userId = row.user_id as string;
      const current = assignmentsByItem.get(itemId) ?? [];
      current.push(userId);
      assignmentsByItem.set(itemId, current);
    }

    const shareUserIds = (shareRows ?? []).map((row) => row.user_id as string);
    const { data: shareProfiles } = shareUserIds.length
      ? await supabase.from('profiles').select('id, full_name, email').in('id', shareUserIds)
      : { data: [] };
    const shareNames = new Map(
      ((shareProfiles ?? []) as unknown as ProfileRow[]).map((profile) => [
        profile.id,
        profile.full_name?.trim() || profile.email || 'Member',
      ]),
    );

    setReceiptDetail({
      transactionId,
      merchant: receiptRow.merchant as string,
      occurredOn: receiptRow.occurred_on as string,
      subtotal: Number(receiptRow.subtotal),
      tax: Number(receiptRow.tax),
      serviceCharge: Number(receiptRow.service_charge),
      grandTotal: Number(receiptRow.grand_total),
      items: (itemRows ?? []).map((row) => ({
        id: row.id as string,
        name: row.name as string,
        quantity: Number(row.quantity),
        unitPrice: Number(row.unit_price),
        lineTotal: Number(row.line_total),
        assigneeUserIds: assignmentsByItem.get(row.id as string) ?? [],
      })),
      participantShares: (shareRows ?? []).map((row) => ({
        userId: row.user_id as string,
        name: shareNames.get(row.user_id as string) ?? 'Member',
        itemsSubtotal: Number(row.items_subtotal),
        taxShare: Number(row.tax_share),
        serviceShare: Number(row.service_share),
        totalShare: Number(row.total_share),
      })),
    });
    setIsLoadingReceiptDetail(false);
  }, [organizationId]);

  const openExpenseDetails = (expense: ExpenseItem) => {
    setSelectedExpense(expense);
    setIsReceiptModalVisible(true);
    if (expense.hasReceipt) {
      void loadReceiptDetail(expense.id);
    } else {
      setReceiptDetail(null);
      setIsLoadingReceiptDetail(false);
    }
  };

  const reviewExpense = async (status: 'APPROVED' | 'REJECTED') => {
    if (!selectedExpense) return;
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      showToast('error', 'Could not review transaction', userError?.message ?? 'Sign in again and retry.');
      return;
    }
    const { data, error } = await supabase
      .from('transactions')
      .update({
        status: status.toLowerCase(),
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', selectedExpense.id)
      .eq('organization_id', organizationId)
      .select('id')
      .maybeSingle();
    if (error || !data) {
      showToast(
        'error',
        'Could not review transaction',
        error?.message ?? 'You may not have permission to review this transaction.',
      );
      return;
    }
    await loadTransactions();
    setIsReceiptModalVisible(false);
    showToast('success', `Transaction ${status.toLowerCase()}`, `The transaction was ${status.toLowerCase()} successfully.`);
  };

  const handleAddIncome = () => {
    setIsAddRevenueModalVisible(true);
  };

  const handleAddExpense = () => {
    setIsAddExpenseModalVisible(true);
  };

  const handleSearchFilter = () => {
    const hasInvalidDate = (fromDate !== '' && !isValidLocalDate(fromDate))
      || (toDate !== '' && !isValidLocalDate(toDate));
    if (hasInvalidDate || (fromDate !== '' && toDate !== '' && fromDate > toDate)) {
      showMessage('Check date range', 'Enter each date as YYYY-MM-DD and make sure the start is not after the end.');
      return;
    }
    setAppliedFromDate(fromDate);
    setAppliedToDate(toDate);
  };

  const openDatePicker = (target: 'from' | 'to') => {
    const currentValue = target === 'from' ? fromDate : toDate;
    setCalendarMonth(currentValue ? new Date(`${currentValue}T12:00:00`) : new Date());
    setDatePickerTarget(target);
  };

  const chooseCalendarDate = (day: number) => {
    const selectedDate = toLocalDateString(
      calendarMonth.getFullYear(),
      calendarMonth.getMonth(),
      day,
    );
    if (datePickerTarget === 'from') setFromDate(selectedDate);
    if (datePickerTarget === 'to') setToDate(selectedDate);
    setDatePickerTarget(null);
  };

  const clearCalendarDate = () => {
    if (datePickerTarget === 'from') setFromDate('');
    if (datePickerTarget === 'to') setToDate('');
    setDatePickerTarget(null);
  };

  const calendarDays = getCalendarDays(calendarMonth.getFullYear(), calendarMonth.getMonth());
  const selectedCalendarDate = datePickerTarget === 'from' ? fromDate : toDate;

  const saveIncome = async (income: Partial<IncomeItem>): Promise<boolean> => {
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      showToast('error', 'Could not save revenue', userError?.message ?? 'Sign in again and retry.');
      return false;
    }
    const { error } = await supabase.from('transactions').insert({
      organization_id: organizationId,
      type: 'income',
      amount: income.numericTotal,
      occurred_on: income.date,
      source_or_category: income.from,
      description: income.description ?? '',
      status: 'approved',
      submitted_by: user.id,
    });
    if (error) {
      showToast('error', 'Could not save revenue', error.message);
      return false;
    }
    await loadTransactions();
    showToast('success', 'Revenue saved', 'The revenue entry was added successfully.');
    return true;
  };

  const saveScannedReceipt = async (draft: ReceiptDraft): Promise<boolean> => {
    const participantShares = computeParticipantShares({
      items: draft.items.map((item) => ({
        lineTotal: item.lineTotal,
        assigneeUserIds: item.assigneeUserIds,
      })),
      tax: draft.tax,
      serviceCharge: draft.serviceCharge,
    });

    const { data: transactionId, error } = await supabase.rpc('save_scanned_expense', {
      p_payload: {
        organization_id: organizationId,
        merchant: draft.merchant,
        occurred_on: draft.occurredOn,
        description: draft.description,
        subtotal: draft.subtotal,
        tax: draft.tax,
        service_charge: draft.serviceCharge,
        grand_total: draft.grandTotal,
        items: draft.items.map((item, index) => ({
          name: item.name,
          quantity: item.quantity,
          unit_price: item.unitPrice,
          line_total: item.lineTotal,
          sort_order: item.sortOrder ?? index + 1,
          assignee_user_ids: item.assigneeUserIds,
        })),
        participant_shares: participantShares.map((share) => ({
          user_id: share.userId,
          items_subtotal: share.itemsSubtotal,
          tax_share: share.taxShare,
          service_share: share.serviceShare,
          total_share: share.totalShare,
        })),
      },
    });

    if (error || !transactionId) {
      showToast(
        'error',
        'Could not save receipt',
        error?.message ?? 'You may not have permission to add this expense.',
      );
      return false;
    }

    await loadTransactions();
    setIsReceiptReviewVisible(false);
    setReceiptDraft(null);
    setIsAddExpenseModalVisible(false);
    showToast('success', 'Expense saved', 'The scanned receipt was submitted for review.');
    return true;
  };

  const saveExpense = async (expense: Partial<ExpenseItem>): Promise<boolean> => {
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      showToast('error', 'Could not save expense', userError?.message ?? 'Sign in again and retry.');
      return false;
    }
    const { error } = await supabase.from('transactions').insert({
      organization_id: organizationId,
      type: 'expense',
      amount: expense.numericTotal,
      occurred_on: expense.date,
      source_or_category: expense.typeOfCost,
      description: expense.description ?? '',
      status: 'pending',
      submitted_by: user.id,
    });
    if (error) {
      showToast('error', 'Could not save expense', error.message);
      return false;
    }
    await loadTransactions();
    showToast('success', 'Expense saved', 'The expense was submitted successfully.');
    return true;
  };

  return (
    <View style={styles.root}>
      <ScreenHeader title="Budgeting" subtitle="Organization finances" onBack={onBack} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {isLoading && <Text style={styles.emptyTableText}>Loading transactions...</Text>}
        {/* Top Summary Card (Fintech Hero Style) */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryWatermark} pointerEvents="none">
            <Svg width={170} height={170} viewBox="0 0 170 170">
              <Circle cx="130" cy="34" r="52" stroke="rgba(255,255,255,0.08)" strokeWidth={1.5} fill="none" />
              <Circle cx="130" cy="34" r="78" stroke="rgba(255,255,255,0.05)" strokeWidth={1.5} fill="none" />
            </Svg>
          </View>
          <Text style={styles.summarySubLabel}>Total Budget Available</Text>
          <Text
            style={styles.summaryAmount}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.65}
          >
            Rp{formatAmount(Math.max(availableBudget, 0))}
          </Text>

          {/* Stats Row */}
          <View style={styles.statsRow}>
            <View style={styles.statMiniCard}>
              <Text style={styles.statLabel}>Revenue</Text>
              <Text
                style={styles.revenueText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.65}
              >
                + Rp{formatAmount(subtotalIncome)}
              </Text>
            </View>
            <View style={styles.statMiniCard}>
              <Text style={styles.statLabel}>Expenditures</Text>
              <Text
                style={styles.expenditureText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.65}
              >
                - Rp{formatAmount(subtotalExpense)}
              </Text>
            </View>
          </View>

          {/* Progress Bar */}
          <View style={styles.progressRow}>
            <Text style={styles.progressLabel}>Budget Spent</Text>
            <Text style={styles.progressPercentage}>{budgetSpentPercentage}%</Text>
          </View>
          <View style={styles.progressBarTrack}>
            <View style={[styles.progressBarFill, { width: `${Math.min(budgetSpentPercentage, 100)}%` }]} />
          </View>
        </View>

        {/* Date Filter Card */}
        <View style={styles.filterCard}>
          <View style={styles.filterRow}>
            <TouchableOpacity
              style={styles.filterBox}
              onPress={() => openDatePicker('from')}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Choose start date"
            >
              <Text style={styles.filterLabel}>From</Text>
              <View style={styles.filterValueRow}>
                <Text
                  style={[styles.filterDateInput, !fromDate && styles.filterDatePlaceholder]}
                  numberOfLines={1}
                >
                  {fromDate || 'YYYY-MM-DD'}
                </Text>
                <Svg width={14} height={14} viewBox="0 0 24 24">
                  <Rect x="3" y="4" width="18" height="18" rx="3" stroke={colors.primary} strokeWidth={2} fill="none" />
                  <Path d="M16 2V6M8 2V6M3 10H21" stroke={colors.primary} strokeWidth={2} strokeLinecap="round" />
                </Svg>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.filterBox}
              onPress={() => openDatePicker('to')}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Choose end date"
            >
              <Text style={styles.filterLabel}>To</Text>
              <View style={styles.filterValueRow}>
                <Text
                  style={[styles.filterDateInput, !toDate && styles.filterDatePlaceholder]}
                  numberOfLines={1}
                >
                  {toDate || 'YYYY-MM-DD'}
                </Text>
                <Svg width={14} height={14} viewBox="0 0 24 24">
                  <Rect x="3" y="4" width="18" height="18" rx="3" stroke={colors.primary} strokeWidth={2} fill="none" />
                  <Path d="M16 2V6M8 2V6M3 10H21" stroke={colors.primary} strokeWidth={2} strokeLinecap="round" />
                </Svg>
              </View>
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.searchBtn} onPress={handleSearchFilter} activeOpacity={0.85}>
            <Text style={styles.searchBtnText}>Search</Text>
          </TouchableOpacity>
        </View>

        {/* Revenue Details Table */}
        <View style={styles.tableSection}>
          <Text style={styles.tableTitle}>Revenue details</Text>
          <View style={styles.tableCard}>
            {!isLoading && incomes.length === 0 && (
              <Text style={styles.emptyTableText}>No revenue in this date range.</Text>
            )}
            {incomes.map((item, idx) => (
              <View key={item.id} style={[styles.transactionRow, idx % 2 === 1 && styles.transactionRowAlt]}>
                <Text style={styles.transactionDate}>{item.date}</Text>
                <View style={styles.transactionInfo}>
                  <Text style={styles.transactionTitle} numberOfLines={1}>{item.from}</Text>
                  {item.description ? (
                    <Text style={styles.transactionDescription} numberOfLines={1}>{item.description}</Text>
                  ) : null}
                </View>
                <Text style={styles.transactionAmount}>Rp{item.total}</Text>
              </View>
            ))}

            {/* Subtotal Footer */}
            <View style={styles.tableFooterRow}>
              <Text style={styles.footerLabel} numberOfLines={1}>Subtotal Revenue</Text>
              <Text style={styles.footerValue}>{subtotalIncome.toLocaleString('id-ID')}</Text>
            </View>
          </View>

          {canAddRevenue && (
            <TouchableOpacity style={styles.addIncomeBtn} onPress={handleAddIncome} activeOpacity={0.8}>
              <Text style={styles.addIncomeBtnText}>+ Add Revenue</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Expense Details Table */}
        <View style={styles.tableSection}>
          <Text style={styles.tableTitle}>Expense details</Text>
          <View style={styles.tableCard}>
            {!isLoading && expenses.length === 0 && (
              <Text style={styles.emptyTableText}>No expenses in this date range.</Text>
            )}
            {expenses.map((item, idx) => (
              <TouchableOpacity
                key={item.id}
                style={[styles.transactionRow, idx % 2 === 1 && styles.transactionRowAlt]}
                onPress={() => openExpenseDetails(item)}
                activeOpacity={0.7}
              >
                <Text style={styles.transactionDate}>{item.date}</Text>
                <View style={styles.transactionInfo}>
                  <Text style={styles.transactionTitle} numberOfLines={1}>{item.typeOfCost}</Text>
                  {item.status && (
                    <View style={[
                      styles.statusPill,
                      item.status === 'PENDING' && styles.statusPillPending,
                      item.status === 'APPROVED' && styles.statusPillApproved,
                      item.status === 'REJECTED' && styles.statusPillRejected,
                    ]}>
                      <Text style={[
                        styles.statusPillText,
                        item.status === 'PENDING' && styles.statusPillTextPending,
                        item.status === 'APPROVED' && styles.statusPillTextApproved,
                        item.status === 'REJECTED' && styles.statusPillTextRejected,
                      ]}>
                        {item.status}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.transactionTrailing}>
                  <Text style={styles.transactionAmount}>Rp{item.total}</Text>
                  <View style={styles.proveCell}>
                    <Svg width={18} height={18} viewBox="0 0 24 24">
                      <Path
                        d="M14 2H6C4.9 2 4 2.9 4 4V20C4 21.1 4.9 22 6 22H18C19.1 22 20 21.1 20 20V8L14 2Z"
                        fill="none"
                        stroke={item.status === 'PENDING' ? colors.warning : colors.primary}
                        strokeWidth={1.8}
                        strokeLinecap="round"
                      />
                      <Path d="M14 2V8H20M16 13H8M16 17H8M10 9H8" stroke={item.status === 'PENDING' ? colors.warning : colors.primary} strokeWidth={1.8} strokeLinecap="round" />
                    </Svg>
                  </View>
                </View>
              </TouchableOpacity>
            ))}

            {/* Subtotal Footer */}
            <View style={styles.tableFooterRow}>
              <Text style={styles.footerLabel} numberOfLines={1}>Subtotal Expenses</Text>
              <Text style={styles.footerValue}>{subtotalExpense.toLocaleString('id-ID')}</Text>
            </View>
          </View>

          {canAddExpense && (
            <TouchableOpacity style={styles.addExpenseBtn} onPress={handleAddExpense} activeOpacity={0.85}>
              <Text style={styles.addExpenseBtnText}>+ Add Expense</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Pending Verification Banner */}
        <TouchableOpacity
          style={styles.pendingBanner}
          onPress={() => {
            if (pendingExpenses[0]) openExpenseDetails(pendingExpenses[0]);
          }}
          activeOpacity={0.8}
          disabled={pendingExpenses.length === 0}
        >
          <View style={styles.pendingLeft}>
            <View style={styles.checkIconBox}>
              <Svg width={12} height={12} viewBox="0 0 20 20">
                <Path d="M4 10.5L8 14.5L16 6.5" stroke={colors.primary} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </Svg>
            </View>
            <Text style={styles.pendingBannerText} numberOfLines={2}>
              {pendingExpenses.length > 0
                ? `${pendingExpenses.length} transaction${pendingExpenses.length === 1 ? '' : 's'} pending review`
                : 'All transactions reviewed'}
            </Text>
          </View>
          <Text style={styles.pendingChevron}>&gt;</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Transaction Details Modal */}
      <TransactionDetailsModal
        visible={isReceiptModalVisible}
        onClose={() => {
          setIsReceiptModalVisible(false);
          setReceiptDetail(null);
        }}
        expense={selectedExpense}
        receiptDetail={receiptDetail}
        isLoadingReceipt={isLoadingReceiptDetail}
        onApprove={() => reviewExpense('APPROVED')}
        onReject={() => reviewExpense('REJECTED')}
        canReview={canReviewTransactions}
      />

      {/* Add Revenue Modal */}
      <AddRevenueModal
        visible={isAddRevenueModalVisible}
        onClose={() => setIsAddRevenueModalVisible(false)}
        onAdd={saveIncome}
      />

      {/* Add Expense Modal */}
      <AddExpenseModal
        visible={isAddExpenseModalVisible}
        onClose={() => setIsAddExpenseModalVisible(false)}
        onAdd={saveExpense}
        onReceiptScanned={(draft) => {
          setReceiptDraft(draft);
          setIsReceiptReviewVisible(true);
        }}
      />

      <ReceiptReviewModal
        visible={isReceiptReviewVisible}
        initialDraft={receiptDraft}
        members={receiptMembers}
        onClose={() => {
          setIsReceiptReviewVisible(false);
          setReceiptDraft(null);
        }}
        onSave={saveScannedReceipt}
      />

      {/* Compact date picker */}
      <Modal
        visible={datePickerTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDatePickerTarget(null)}
      >
        <View style={styles.calendarOverlay}>
          <View style={styles.calendarCard}>
            <View style={styles.calendarMonthRow}>
              <TouchableOpacity
                style={styles.calendarArrow}
                onPress={() => setCalendarMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Previous month"
              >
                <Svg width={16} height={16} viewBox="0 0 24 24">
                  <Path d="M15 18L9 12L15 6" stroke={colors.text} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </TouchableOpacity>
              <Text style={styles.calendarMonthTitle} numberOfLines={1}>
                {calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </Text>
              <TouchableOpacity
                style={styles.calendarArrow}
                onPress={() => setCalendarMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Next month"
              >
                <Svg width={16} height={16} viewBox="0 0 24 24">
                  <Path d="M9 18L15 12L9 6" stroke={colors.text} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </TouchableOpacity>
            </View>

            <View style={styles.calendarWeekdays}>
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((weekday, index) => (
                <Text key={`${weekday}-${index}`} style={styles.calendarWeekday}>{weekday}</Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarDays.map((day, index) => {
                if (day === null) {
                  return <View key={`empty-${index}`} style={styles.calendarDayCell} />;
                }
                const dateValue = toLocalDateString(calendarMonth.getFullYear(), calendarMonth.getMonth(), day);
                const isSelected = dateValue === selectedCalendarDate;
                return (
                  <TouchableOpacity
                    key={dateValue}
                    style={styles.calendarDayCell}
                    onPress={() => chooseCalendarDate(day)}
                    accessibilityRole="button"
                    accessibilityLabel={dateValue}
                    accessibilityState={{ selected: isSelected }}
                  >
                    <Text style={[styles.calendarDayText, isSelected && styles.calendarDayTextSelected]}>
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.calendarFooter}>
              <TouchableOpacity onPress={clearCalendarDate} activeOpacity={0.7}>
                <Text style={styles.calendarClearText}>Clear date</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.calendarCloseButton}
                onPress={() => setDatePickerTarget(null)}
                activeOpacity={0.8}
              >
                <Text style={styles.calendarCloseText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  scroll: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 40,
    gap: 18,
  },
  summaryCard: {
    backgroundColor: heroBg,
    borderRadius: 24,
    padding: 22,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: colors.primaryDark,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
  summaryWatermark: {
    position: 'absolute',
    top: -12,
    right: -14,
  },
  summarySubLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.75)',
    marginBottom: 4,
  },
  summaryAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.7,
    marginBottom: 18,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  statMiniCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  statLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.72)',
    marginBottom: 3,
  },
  revenueText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#6EE7B7',
  },
  expenditureText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FCA5A5',
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 7,
  },
  progressLabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.75)',
  },
  progressPercentage: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  progressBarTrack: {
    width: '100%',
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  filterCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    shadowColor: colors.text,
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  filterBox: {
    flex: 1,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  filterLabel: {
    fontSize: 10,
    color: colors.muted,
    marginBottom: 2,
  },
  filterValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterDateText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
  },
  filterDateInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 11,
    fontWeight: '700',
    color: colors.text,
    padding: 0,
  },
  filterDatePlaceholder: {
    color: colors.muted,
  },
  calendarOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  calendarCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.surface,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  calendarMonthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  calendarArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarMonthTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
    marginHorizontal: 8,
  },
  calendarWeekdays: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  calendarWeekday: {
    width: '14.2857%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '800',
    color: colors.muted,
    paddingVertical: 7,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarDayCell: {
    width: '14.2857%',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarDayText: {
    width: 30,
    height: 30,
    borderRadius: 15,
    overflow: 'hidden',
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
    fontSize: 12,
    color: colors.text,
  },
  calendarDayTextSelected: {
    backgroundColor: colors.primary,
    color: colors.surface,
    fontWeight: '800',
    lineHeight: 30,
  },
  calendarFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  calendarClearText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  calendarCloseButton: {
    minWidth: 92,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  calendarCloseText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.primary,
  },
  emptyTableText: {
    paddingHorizontal: 14,
    paddingVertical: 16,
    color: colors.muted,
    fontSize: 12,
    textAlign: 'center',
  },
  searchBtn: {
    height: 46,
    backgroundColor: colors.primary,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  tableSection: {
    gap: 10,
  },
  tableTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.2,
  },
  tableCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  transactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 66,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  transactionRowAlt: {
    backgroundColor: colors.background,
  },
  transactionDate: {
    flexShrink: 0,
    color: colors.muted,
    fontSize: 11,
    fontWeight: '600',
    marginRight: 10,
  },
  transactionInfo: {
    flex: 1,
    minWidth: 0,
  },
  transactionTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  transactionDescription: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 3,
  },
  transactionAmount: {
    flexShrink: 0,
    marginLeft: 8,
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
  },
  transactionTrailing: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    marginLeft: 10,
  },
  statusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
  },
  statusPillPending: {
    backgroundColor: colors.warningSoft,
  },
  statusPillApproved: {
    backgroundColor: colors.successSoft,
  },
  statusPillRejected: {
    backgroundColor: colors.dangerSoft,
  },
  statusPillText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  statusPillTextPending: {
    color: colors.warningText,
  },
  statusPillTextApproved: {
    color: colors.successText,
  },
  statusPillTextRejected: {
    color: colors.dangerText,
  },
  proveCell: {
    marginTop: 4,
  },
  tableFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: colors.primarySoft,
  },
  footerLabel: {
    flex: 1,
    marginRight: 12,
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  footerValue: {
    flexShrink: 0,
    fontSize: 14,
    fontWeight: '800',
    color: colors.primary,
  },
  addIncomeBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addIncomeBtnText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  addExpenseBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  addExpenseBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.warningSoft,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 20,
  },
  pendingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  checkIconBox: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.warning,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  pendingBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: colors.warningText,
  },
  pendingChevron: {
    flexShrink: 0,
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '700',
    color: colors.warningText,
  },
  });
};