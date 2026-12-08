import React, { useEffect, useMemo, useState } from 'react';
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
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { PrimaryButton } from '../../auth/components/PrimaryButton';
import { showMessage } from '../../auth/utils/feedback';
import type { ReceiptDraft, ReceiptLineDraft, ReceiptMember } from '../types';
import {
  computeParticipantShares,
  formatRupiah,
  parseRupiahInput,
  validateLineTotals,
  validateReceiptTotals,
} from '../utils/receiptMath';
import { isValidLocalDate } from '../../../lib/date';
import { useKeyboardInset } from '../hooks/useKeyboardInset';

interface ReceiptReviewModalProps {
  visible: boolean;
  initialDraft: ReceiptDraft | null;
  members: ReceiptMember[];
  onClose: () => void;
  onSave: (draft: ReceiptDraft) => Promise<boolean>;
}

function recomputeLine(line: ReceiptLineDraft): ReceiptLineDraft {
  const lineTotal = line.quantity * line.unitPrice;
  return { ...line, lineTotal };
}

function recomputeSubtotal(items: ReceiptLineDraft[]): number {
  return items.reduce((sum, item) => sum + item.lineTotal, 0);
}

export function ReceiptReviewModal({
  visible,
  initialDraft,
  members,
  onClose,
  onSave,
}: ReceiptReviewModalProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const keyboardInset = useKeyboardInset();
  const [draft, setDraft] = useState<ReceiptDraft | null>(initialDraft);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setDraft(initialDraft);
    }
  }, [initialDraft, visible]);

  const participantShares = useMemo(() => {
    if (!draft) return [];
    return computeParticipantShares({
      items: draft.items.map((item) => ({
        lineTotal: item.lineTotal,
        assigneeUserIds: item.assigneeUserIds,
      })),
      tax: draft.tax,
      serviceCharge: draft.serviceCharge,
    });
  }, [draft]);

  if (!draft) return null;

  const memberName = (userId: string) => members.find((member) => member.userId === userId)?.name ?? 'Member';

  const updateItem = (localId: string, patch: Partial<ReceiptLineDraft>) => {
    setDraft((current) => {
      if (!current) return current;
      const items = current.items.map((item) => {
        if (item.localId !== localId) return item;
        const next = { ...item, ...patch };
        return recomputeLine(next);
      });
      const subtotal = recomputeSubtotal(items);
      const grandTotal = subtotal + current.tax + current.serviceCharge;
      return { ...current, items, subtotal, grandTotal };
    });
  };

  const toggleAssignee = (localId: string, userId: string) => {
    setDraft((current) => {
      if (!current) return current;
      const items = current.items.map((item) => {
        if (item.localId !== localId) return item;
        const has = item.assigneeUserIds.includes(userId);
        const assigneeUserIds = has
          ? item.assigneeUserIds.filter((id) => id !== userId)
          : [...item.assigneeUserIds, userId];
        return { ...item, assigneeUserIds };
      });
      return { ...current, items };
    });
  };

  const addLine = () => {
    setDraft((current) => {
      if (!current) return current;
      const sortOrder = current.items.length + 1;
      const items = [
        ...current.items,
        {
          localId: `line-${Date.now()}`,
          name: '',
          quantity: 1,
          unitPrice: 0,
          lineTotal: 0,
          assigneeUserIds: [],
          sortOrder,
        },
      ];
      return { ...current, items, subtotal: recomputeSubtotal(items) };
    });
  };

  const removeLine = (localId: string) => {
    setDraft((current) => {
      if (!current || current.items.length <= 1) return current;
      const items = current.items.filter((item) => item.localId !== localId);
      const subtotal = recomputeSubtotal(items);
      return {
        ...current,
        items,
        subtotal,
        grandTotal: subtotal + current.tax + current.serviceCharge,
      };
    });
  };

  const handleSave = async () => {
    if (!draft.merchant.trim()) {
      showMessage('Merchant required', 'Enter the store or merchant name.');
      return;
    }
    if (!isValidLocalDate(draft.occurredOn)) {
      showMessage('Check date', 'Enter the receipt date as YYYY-MM-DD.');
      return;
    }

    for (const item of draft.items) {
      if (!item.name.trim()) {
        showMessage('Item name required', 'Every line needs a name.');
        return;
      }
      const lineCheck = validateLineTotals(item.quantity, item.unitPrice, item.lineTotal);
      if (!lineCheck.ok) {
        showMessage('Check items', lineCheck.message ?? 'Fix item amounts.');
        return;
      }
    }

    const totalsCheck = validateReceiptTotals(
      draft.items,
      draft.subtotal,
      draft.tax,
      draft.serviceCharge,
      draft.grandTotal,
    );
    if (!totalsCheck.ok) {
      showMessage('Check totals', totalsCheck.message ?? 'Fix receipt totals.');
      return;
    }

    setIsSaving(true);
    const saved = await onSave({
      ...draft,
      merchant: draft.merchant.trim(),
      description: draft.description.trim(),
      items: draft.items.map((item, index) => ({
        ...item,
        name: item.name.trim(),
        sortOrder: index + 1,
      })),
    });
    setIsSaving(false);
    if (saved) onClose();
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
            <View style={styles.handle} />
            <View style={styles.header}>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close receipt review">
                <Text style={styles.closeIcon}>✕</Text>
              </TouchableOpacity>
              <Text style={styles.headerTitle}>Review Receipt</Text>
              <View style={styles.headerSpacer} />
            </View>

            <ScrollView
              style={styles.formScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.content}
            >
              {draft.warning ? (
                <View style={styles.warningBox}>
                  <Text style={styles.warningText}>{draft.warning}</Text>
                </View>
              ) : null}

              <View style={styles.card}>
                <Text style={styles.label}>Merchant</Text>
                <TextInput
                  style={styles.input}
                  value={draft.merchant}
                  onChangeText={(merchant) => setDraft((current) => (current ? { ...current, merchant } : current))}
                  placeholder="Store name"
                  placeholderTextColor={colors.placeholder}
                />
                <Text style={styles.label}>Date</Text>
                <TextInput
                  style={styles.input}
                  value={draft.occurredOn}
                  onChangeText={(occurredOn) => setDraft((current) => (current ? { ...current, occurredOn } : current))}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.placeholder}
                />
                <Text style={styles.label}>Notes</Text>
                <TextInput
                  style={styles.input}
                  value={draft.description}
                  onChangeText={(description) => setDraft((current) => (current ? { ...current, description } : current))}
                  placeholder="Optional description"
                  placeholderTextColor={colors.placeholder}
                />
              </View>

              {draft.items.map((item) => (
                <View key={item.localId} style={styles.card}>
                  <View style={styles.itemHeader}>
                    <Text style={styles.itemTitle}>Item</Text>
                    <TouchableOpacity onPress={() => removeLine(item.localId)} accessibilityRole="button" accessibilityLabel="Remove item">
                      <Text style={styles.removeText}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    style={styles.input}
                    value={item.name}
                    onChangeText={(name) => updateItem(item.localId, { name })}
                    placeholder="Item name"
                    placeholderTextColor={colors.placeholder}
                  />
                  <View style={styles.row}>
                    <View style={styles.fieldHalf}>
                      <Text style={styles.label}>Qty</Text>
                      <TextInput
                        style={styles.input}
                        value={String(item.quantity)}
                        onChangeText={(value) => updateItem(item.localId, { quantity: Math.max(1, parseRupiahInput(value) || 1) })}
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={styles.fieldHalf}>
                      <Text style={styles.label}>Unit (Rp)</Text>
                      <TextInput
                        style={styles.input}
                        value={item.unitPrice > 0 ? formatRupiah(item.unitPrice) : ''}
                        onChangeText={(value) => updateItem(item.localId, { unitPrice: parseRupiahInput(value) })}
                        keyboardType="numeric"
                      />
                    </View>
                  </View>
                  <Text style={styles.lineTotal}>Line total: Rp{formatRupiah(item.lineTotal)}</Text>

                  <Text style={styles.label}>Assign to</Text>
                  <View style={styles.chips}>
                    {members.map((member) => {
                      const active = item.assigneeUserIds.includes(member.userId);
                      return (
                        <TouchableOpacity
                          key={member.userId}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => toggleAssignee(item.localId, member.userId)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>{member.name}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <Text style={styles.hint}>Leave unassigned to keep the line on the organization expense only.</Text>
                </View>
              ))}

              <TouchableOpacity style={styles.addLineBtn} onPress={addLine} accessibilityRole="button">
                <Text style={styles.addLineText}>+ Add item</Text>
              </TouchableOpacity>

              <View style={styles.card}>
                <Text style={styles.label}>Subtotal (Rp)</Text>
                <Text style={styles.readOnlyTotal}>Rp{formatRupiah(draft.subtotal)}</Text>
                <Text style={styles.label}>Tax (Rp)</Text>
                <TextInput
                  style={styles.input}
                  value={draft.tax > 0 ? formatRupiah(draft.tax) : ''}
                  onChangeText={(value) => {
                    const tax = parseRupiahInput(value);
                    setDraft((current) => (
                      current
                        ? { ...current, tax, grandTotal: current.subtotal + tax + current.serviceCharge }
                        : current
                    ));
                  }}
                  keyboardType="numeric"
                />
                <Text style={styles.label}>Service charge (Rp)</Text>
                <TextInput
                  style={styles.input}
                  value={draft.serviceCharge > 0 ? formatRupiah(draft.serviceCharge) : ''}
                  onChangeText={(value) => {
                    const serviceCharge = parseRupiahInput(value);
                    setDraft((current) => (
                      current
                        ? { ...current, serviceCharge, grandTotal: current.subtotal + current.tax + serviceCharge }
                        : current
                    ));
                  }}
                  keyboardType="numeric"
                />
                <Text style={styles.label}>Grand total (Rp)</Text>
                <TextInput
                  style={styles.input}
                  value={draft.grandTotal > 0 ? formatRupiah(draft.grandTotal) : ''}
                  onChangeText={(value) => {
                    setDraft((current) => (current ? { ...current, grandTotal: parseRupiahInput(value) } : current));
                  }}
                  keyboardType="numeric"
                />
              </View>

              {participantShares.length > 0 ? (
                <View style={styles.card}>
                  <Text style={styles.sectionTitle}>Per-person split</Text>
                  {participantShares.map((share) => (
                    <View key={share.userId} style={styles.shareRow}>
                      <Text style={styles.shareName}>{memberName(share.userId)}</Text>
                      <Text style={styles.shareDetail}>
                        Items Rp{formatRupiah(share.itemsSubtotal)} · Tax Rp{formatRupiah(share.taxShare)} · Service Rp{formatRupiah(share.serviceShare)}
                      </Text>
                      <Text style={styles.shareTotal}>Total Rp{formatRupiah(share.totalShare)}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {isSaving ? (
                <ActivityIndicator color={colors.primary} style={styles.loader} />
              ) : (
                <PrimaryButton title="Save expense" onPress={handleSave} />
              )}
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
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 44 : 32,
    maxHeight: '94%',
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  formScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIcon: {
    fontSize: 18,
    color: colors.muted,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  headerSpacer: {
    width: 36,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 12,
  },
  warningBox: {
    backgroundColor: colors.warningSoft,
    borderRadius: 12,
    padding: 12,
  },
  warningText: {
    color: colors.warningText,
    fontSize: 13,
    lineHeight: 18,
  },
  card: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  fieldHalf: {
    flex: 1,
    minWidth: 0,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  removeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.danger,
  },
  lineTotal: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  chip: {
    maxWidth: '100%',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.surface,
  },
  chipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.primary,
  },
  hint: {
    marginTop: 8,
    fontSize: 11,
    color: colors.muted,
    lineHeight: 16,
  },
  addLineBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  addLineText: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: 14,
  },
  readOnlyTotal: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 8,
  },
  shareRow: {
    marginBottom: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  shareName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  shareDetail: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  shareTotal: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
    marginTop: 4,
  },
  loader: {
    marginVertical: 12,
  },
});