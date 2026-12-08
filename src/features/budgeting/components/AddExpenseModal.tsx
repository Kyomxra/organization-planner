import React, { useState } from 'react';
import { useMemo } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { showMessage, showToast } from '../../auth/utils/feedback';
import { ExpenseItem, ReceiptDraft } from '../types';
import { formatLocalDate, isValidLocalDate } from '../../../lib/date';
import { useKeyboardInset } from '../hooks/useKeyboardInset';
import { pickReceiptImage, ReceiptScanUnavailableError } from '../utils/receiptImagePicker';
import { scanReceiptFromUri } from '../services/receiptScanService';

interface AddExpenseModalProps {
  visible: boolean;
  onClose: () => void;
  onAdd: (item: Partial<ExpenseItem>) => Promise<boolean>;
  onReceiptScanned: (draft: ReceiptDraft) => void;
}

export function AddExpenseModal({
  visible,
  onClose,
  onAdd,
  onReceiptScanned,
}: AddExpenseModalProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const keyboardInset = useKeyboardInset();
  const [expenseType, setExpenseType] = useState('Meeting Refreshments');
  const [date, setDate] = useState(() => formatLocalDate(new Date()));
  const [total, setTotal] = useState('');
  const [description, setDescription] = useState('');
  const [isScanning, setIsScanning] = useState(false);

  const handleSave = async () => {
    if (!expenseType.trim()) {
      showMessage('Expense Type Required', 'Please choose or enter the expense type.');
      return;
    }
    const num = Number(total.replace(/\D/g, '')) || 0;
    if (num <= 0) {
      showMessage('Amount Required', 'Enter an expense amount greater than zero.');
      return;
    }
    if (!isValidLocalDate(date)) {
      showMessage('Check date', 'Enter the date as YYYY-MM-DD.');
      return;
    }
    const saved = await onAdd({
      typeOfCost: expenseType.trim(),
      date,
      description: description.trim(),
      total: num.toLocaleString('id-ID'),
      numericTotal: num,
      status: 'PENDING',
    });
    if (!saved) return;
    setTotal('');
    setDescription('');
    onClose();
  };

  const runScan = async (source: 'camera' | 'library') => {
    if (isScanning) return;
    setIsScanning(true);
    try {
      const picked = await pickReceiptImage(source);
      if (!picked) return;
      const draft = await scanReceiptFromUri(picked.uri, picked.mimeType);
      onReceiptScanned(draft);
      onClose();
    } catch (error) {
      if (error instanceof ReceiptScanUnavailableError) {
        showToast('error', 'Scan unavailable', error.message);
        return;
      }
      showToast('error', 'Scan failed', error instanceof Error ? error.message : 'Could not scan the receipt.');
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardWrap}>
          <View style={[styles.sheet, keyboardInset > 0 ? { paddingBottom: keyboardInset } : null]}>
            {/* Grab handle */}
            <View style={styles.handle} />

            {/* Header */}
            <View style={styles.header}>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Text style={styles.closeIcon}>✕</Text>
              </TouchableOpacity>
              <Text style={styles.headerTitle}>Add Expense</Text>
              <TouchableOpacity
                onPress={handleSave}
                style={styles.saveCheckBtn}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Save expense"
              >
                <Svg width={14} height={14} viewBox="0 0 20 20">
                  <Path d="M4 10.5L8 14.5L16 6.5" stroke={colors.surface} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </Svg>
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.formScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.content}
            >
              {/* Form Card */}
              <View style={styles.formCard}>
                {/* Expense Type */}
                <View style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>Expense Type</Text>
                  <TouchableOpacity
                    style={styles.dashedAddBtn}
                    onPress={() => {
                      const types = ['Meeting Refreshments', 'Print Banner', 'Equipment Rental', 'Logistics', 'Snacks'];
                      const next = types[(types.indexOf(expenseType) + 1) % types.length];
                      setExpenseType(next);
                    }}
                  >
                    <Text style={styles.dashedAddBtnText} numberOfLines={1}>
                      + {expenseType ? expenseType : 'Add Other'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.divider} />

                {/* Date */}
                <View style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>Date</Text>
                  <View style={styles.datePickerRow}>
                    <TextInput
                      style={styles.dateInput}
                      value={date}
                      onChangeText={setDate}
                      placeholder="YYYY-MM-DD"
                      keyboardType="numbers-and-punctuation"
                    />
                    <Svg width={16} height={16} viewBox="0 0 24 24" style={styles.calIcon}>
                      <Rect x="3" y="4" width="18" height="18" rx="3" stroke={colors.primary} strokeWidth={2} fill="none" />
                      <Path d="M16 2V6M8 2V6M3 10H21" stroke={colors.primary} strokeWidth={2} strokeLinecap="round" />
                    </Svg>
                  </View>
                </View>

                <View style={styles.divider} />

                {/* Total */}
                <View style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>Total (Rp)</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={total}
                    onChangeText={setTotal}
                    placeholder="0"
                    placeholderTextColor={colors.placeholder}
                    keyboardType="numeric"
                  />
                </View>

                <View style={styles.divider} />

                {/* Description */}
                <View style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>Description</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={description}
                    onChangeText={setDescription}
                    placeholder="Add expense notes"
                    placeholderTextColor={colors.placeholder}
                  />
                </View>
              </View>

              {/* Receipt Card */}
              <View style={styles.receiptCard}>
                <View style={styles.receiptHeader}>
                  <Text style={styles.receiptTitle}>Receipt</Text>
                  <Text style={styles.receiptSubtext}>JPG, PNG • max. 5 MB</Text>
                </View>

                <View style={styles.dropzone}>
                  <View style={styles.imageIconWrapper}>
                    <Svg width={24} height={24} viewBox="0 0 24 24">
                      <Rect x="3" y="3" width="18" height="18" rx="4" stroke={colors.primary} strokeWidth={1.8} fill="none" />
                      <Circle cx="8.5" cy="8.5" r="1.5" fill={colors.primary} />
                      <Path d="M21 15L16 10L5 21" stroke={colors.primary} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  </View>
                  <Text style={styles.dropzoneMainText}>Scan a receipt</Text>
                  <Text style={styles.dropzoneSubText}>Grok reads the photo and fills the form (works in Expo Go; needs network).</Text>
                  {isScanning ? (
                    <ActivityIndicator color={colors.primary} style={styles.scanLoader} />
                  ) : (
                    <View style={styles.scanActions}>
                      <TouchableOpacity
                        style={styles.scanBtn}
                        onPress={() => void runScan('camera')}
                        accessibilityRole="button"
                        accessibilityLabel="Capture receipt with camera"
                      >
                        <Text style={styles.scanBtnText}>Camera</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.scanBtnOutline}
                        onPress={() => void runScan('library')}
                        accessibilityRole="button"
                        accessibilityLabel="Choose receipt from gallery"
                      >
                        <Text style={styles.scanBtnOutlineText}>Gallery</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  keyboardWrap: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 44 : 32,
    maxHeight: '92%',
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 10,
  },
  handle: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeIcon: {
    fontSize: 16,
    color: colors.text,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.3,
  },
  saveCheckBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  formScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 6,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
  },
  fieldLabel: {
    flexShrink: 0,
    marginRight: 12,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  fieldInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    color: colors.text,
    textAlign: 'left',
    paddingVertical: 0,
    outlineWidth: 0,
  },
  dashedAddBtn: {
    flexShrink: 1,
    minWidth: 0,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderStyle: 'dashed',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  dashedAddBtnText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  datePickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  dateValueText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    marginRight: 8,
  },
  dateInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    padding: 0,
  },
  calIcon: {
    marginLeft: 'auto',
  },
  divider: {
    height: 1,
    backgroundColor: colors.background,
  },
  receiptCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 14,
  },
  receiptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  receiptTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },
  receiptSubtext: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: '500',
  },
  dropzone: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderStyle: 'dashed',
    borderRadius: 16,
    backgroundColor: colors.background,
    paddingVertical: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  dropzoneMainText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
    marginBottom: 4,
  },
  dropzoneSubText: {
    fontSize: 11,
    color: colors.muted,
    textAlign: 'center',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  scanLoader: {
    marginTop: 8,
  },
  scanActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  scanBtn: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
  },
  scanBtnText: {
    color: colors.surface,
    fontWeight: '700',
    fontSize: 13,
  },
  scanBtnOutline: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  scanBtnOutlineText: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: 13,
  },
});
