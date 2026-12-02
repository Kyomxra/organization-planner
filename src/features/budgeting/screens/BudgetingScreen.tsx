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
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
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
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={onBack} style={styles.backBtn} hitSlop={10}>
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
          <Text style={styles.headerTitle}>Budgeting</Text>
        </View>

      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {isLoading && <Text style={styles.emptyTableText}>Loading transactions...</Text>}
        {/* Top Summary Card */}
        <View style={styles.summaryCard}>
          <Text style={styles.summarySubLabel}>Total Budget Available</Text>
          <Text style={styles.summaryAmount}>Rp{formatAmount(Math.max(availableBudget, 0))}</Text>

          {/* Stats Row */}
          <View style={styles.statsRow}>
            <View>
              <Text style={styles.statLabel}>Revenue</Text>
              <Text style={styles.revenueText}>+ Rp{formatAmount(subtotalIncome)}</Text>
            </View>
            <View>
              <Text style={styles.statLabel}>Expenditures</Text>
              <Text style={styles.expenditureText}>- Rp{formatAmount(subtotalExpense)}</Text>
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
                <Text style={[styles.filterDateInput, !fromDate && styles.filterDatePlaceholder]}>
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
                <Text style={[styles.filterDateInput, !toDate && styles.filterDatePlaceholder]}>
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
            {/* Header */}
            <View style={styles.tableHeader}>
              <Text style={[styles.thText, { width: 30 }]}>No</Text>
              <Text style={[styles.thText, { width: 65 }]}>Date</Text>
              <Text style={[styles.thText, { flex: 1 }]}>From</Text>
              <Text style={[styles.thText, { width: 90, textAlign: 'right' }]}>Total (Rp)</Text>
            </View>

            {/* Rows */}
            {!isLoading && incomes.length === 0 && (
              <Text style={styles.emptyTableText}>No revenue in this date range.</Text>
            )}
            {incomes.map((item, idx) => (
              <View key={item.id} style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]}>
                <Text style={[styles.tdText, { width: 30 }]}>{item.no}</Text>
                <Text style={[styles.tdText, { width: 65 }]}>{item.date}</Text>
                <Text style={[styles.tdText, { flex: 1, fontWeight: '700' }]}>{item.from}</Text>
                <Text style={[styles.tdText, { width: 90, textAlign: 'right', fontWeight: '700' }]}>
                  {item.total}
                </Text>
              </View>
            ))}

            {/* Subtotal Footer */}
            <View style={styles.tableFooterRow}>
              <Text style={styles.footerLabel}>Subtotal Revenue</Text>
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
            {/* Header */}
            <View style={styles.tableHeader}>
              <Text style={[styles.thText, { width: 28 }]}>No</Text>
              <Text style={[styles.thText, { width: 60 }]}>Date</Text>
              <Text style={[styles.thText, { flex: 1 }]}>Type of cost</Text>
              <Text style={[styles.thText, { width: 85, textAlign: 'right' }]}>Total (Rp)</Text>
              <Text style={[styles.thText, { width: 44, textAlign: 'center' }]}>Receipt</Text>
            </View>

            {/* Rows */}
            {!isLoading && expenses.length === 0 && (
              <Text style={styles.emptyTableText}>No expenses in this date range.</Text>
            )}
            {expenses.map((item, idx) => (
              <TouchableOpacity
                key={item.id}
                style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]}
                onPress={() => openExpenseDetails(item)}
                activeOpacity={0.7}
              >
                <Text style={[styles.tdText, { width: 28 }]}>{item.no}</Text>
                <Text style={[styles.tdText, { width: 60 }]}>{item.date}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.tdText, { fontWeight: '700' }]}>{item.typeOfCost}</Text>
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
                <Text style={[styles.tdText, { width: 85, textAlign: 'right', fontWeight: '700' }]}>
                  {item.total}
                </Text>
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
              </TouchableOpacity>
            ))}

            {/* Subtotal Footer */}
            <View style={styles.tableFooterRow}>
              <Text style={styles.footerLabel}>Subtotal Expenses</Text>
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
            <Text style={styles.pendingBannerText}>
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
                accessibilityRole="button"
                accessibilityLabel="Previous month"
              >
                <Svg width={16} height={16} viewBox="0 0 24 24">
                  <Path d="M15 18L9 12L15 6" stroke={colors.text} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </TouchableOpacity>
              <Text style={styles.calendarMonthTitle}>
                {calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </Text>
              <TouchableOpacity
                style={styles.calendarArrow}
                onPress={() => setCalendarMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}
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
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surface,
    borderWidth: 1.2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 40,
    gap: 18,
  },
  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.text,
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  summarySubLabel: {
    fontSize: 11,
    color: colors.muted,
    marginBottom: 2,
  },
  summaryAmount: {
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
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  filterCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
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
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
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
    height: 44,
    backgroundColor: colors.primary,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: {
    color: colors.surface,
    fontSize: 13,
    fontWeight: '800',
  },
  tableSection: {
    gap: 10,
  },
  tableTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },
  tableCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  thText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.surface,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.background,
  },
  tableRowAlt: {
    backgroundColor: colors.background,
  },
  tdText: {
    fontSize: 11,
    color: colors.text,
  },
  statusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 3,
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
    fontWeight: '800',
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
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.primarySoft,
  },
  footerLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.text,
  },
  footerValue: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.primary,
  },
  addIncomeBtn: {
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addIncomeBtnText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  addExpenseBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primaryDark,
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 2,
  },
  addExpenseBtnText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: '800',
  },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.warning100,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 20,
  },
  pendingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  checkIconBox: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  pendingBannerText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.warning500,
  },
  pendingChevron: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.warning500,
  },
});