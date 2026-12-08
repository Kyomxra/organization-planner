import React, { useState } from 'react';
import { useMemo } from 'react';
import {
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
import { showMessage } from '../../auth/utils/feedback';
import { IncomeItem } from '../types';
import { formatLocalDate, isValidLocalDate } from '../../../lib/date';
import { useKeyboardInset } from '../hooks/useKeyboardInset';

interface AddRevenueModalProps {
  visible: boolean;
  onClose: () => void;
  onAdd: (item: Partial<IncomeItem>) => Promise<boolean>;
}

export function AddRevenueModal({ visible, onClose, onAdd }: AddRevenueModalProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const keyboardInset = useKeyboardInset();
  const [source, setSource] = useState('');
  const [date, setDate] = useState(() => formatLocalDate(new Date()));
  const [total, setTotal] = useState('');
  const [description, setDescription] = useState('');

  const handleSave = async () => {
    if (!source.trim()) {
      showMessage('Source Required', 'Please enter the name of the revenue source.');
      return;
    }
    const num = Number(total.replace(/\D/g, '')) || 0;
    if (num <= 0) {
      showMessage('Amount Required', 'Enter a revenue amount greater than zero.');
      return;
    }
    if (!isValidLocalDate(date)) {
      showMessage('Check date', 'Enter the date as YYYY-MM-DD.');
      return;
    }
    const saved = await onAdd({
      from: source.trim(),
      date,
      total: num.toLocaleString('id-ID'),
      numericTotal: num,
      description: description.trim(),
    });
    if (!saved) return;
    setSource('');
    setTotal('');
    setDescription('');
    onClose();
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
            {/* Drag Handle */}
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
              <Text style={styles.headerTitle}>Add Revenue</Text>
              <TouchableOpacity
                onPress={handleSave}
                style={styles.saveCheckBtn}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Save revenue"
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
                {/* Source */}
                <View style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>Source</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={source}
                    onChangeText={setSource}
                    placeholder="Name of revenue source"
                    placeholderTextColor={colors.placeholder}
                  />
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
                    placeholder="Add revenue notes"
                    placeholderTextColor={colors.placeholder}
                  />
                </View>
              </View>

              {/* Disclaimer callout */}
              <View style={styles.disclaimerBox}>
                <Svg width={18} height={18} viewBox="0 0 24 24" style={styles.infoIcon}>
                  <Circle cx="12" cy="12" r="10" stroke={colors.primary} strokeWidth={2} fill="none" />
                  <Path d="M9.09 9A3 3 0 0 1 15 10C15 12 12 13 12 13M12 17H12.01" stroke={colors.primary} strokeWidth={2} strokeLinecap="round" />
                </Svg>
                <Text style={styles.disclaimerText}>
                  Ensure that the amounts and sources of income match the organization's records.
                </Text>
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
    justifyContent: 'flex-end',
    backgroundColor: colors.overlay,
  },
  keyboardWrap: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 44 : 32,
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
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  closeBtn: {
    width: 32,
    height: 32,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  closeIcon: {
    fontSize: 16,
    color: colors.muted,
    fontWeight: '700',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
  },
  saveCheckBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  content: {
    paddingBottom: 20,
    gap: 14,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 16,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldLabel: {
    flexShrink: 0,
    marginRight: 12,
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  fieldInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    color: colors.text,
    padding: 0,
    textAlign: 'left',
  },
  datePickerRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateValueText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    marginRight: 6,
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
    marginLeft: 2,
  },
  divider: {
    height: 1,
    backgroundColor: colors.background,
    marginVertical: 14,
  },
  disclaimerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  infoIcon: {
    marginRight: 10,
  },
  disclaimerText: {
    flex: 1,
    fontSize: 11,
    color: colors.text,
    lineHeight: 16,
  },
});
