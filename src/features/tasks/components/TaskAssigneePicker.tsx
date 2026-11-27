import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';

export interface PickerPerson {
  userId: string;
  name: string;
  email: string;
  role: 'member' | 'coordinator';
}

export interface PickerDivision {
  id: string;
  name: string;
}

interface TaskAssigneePickerProps {
  divisions: PickerDivision[];
  canChooseDivisions: boolean;
  lockedDivisionId: string;
  selectedDivisionIds: string[];
  wholeDivisionIds: string[];
  selectedUserIds: string[];
  peopleByDivision: Record<string, PickerPerson[]>;
  onToggleDivision: (divisionId: string) => void;
  onToggleWholeDivision: (divisionId: string) => void;
  onToggleRole: (divisionId: string, role: PickerPerson['role']) => void;
  onToggleUser: (userId: string) => void;
}

function Checkbox({ checked, disabled }: { checked: boolean; disabled?: boolean }) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={[styles.checkbox, checked && styles.checkboxChecked, disabled && styles.checkboxDisabled]}>
      {checked ? <Text style={styles.checkmark}>✓</Text> : null}
    </View>
  );
}

export function TaskAssigneePicker({
  divisions,
  canChooseDivisions,
  lockedDivisionId,
  selectedDivisionIds,
  wholeDivisionIds,
  selectedUserIds,
  peopleByDivision,
  onToggleDivision,
  onToggleWholeDivision,
  onToggleRole,
  onToggleUser,
}: TaskAssigneePickerProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const divisionName = (id: string) => divisions.find((item) => item.id === id)?.name ?? 'Division';

  return (
    <View>
      <Text style={styles.label}>DIVISIONS</Text>
      {canChooseDivisions ? (
        <View style={styles.chips}>
          {divisions.map((division) => {
            const active = selectedDivisionIds.includes(division.id);
            const locked = division.id === lockedDivisionId && active;
            return (
              <TouchableOpacity
                key={division.id}
                style={[styles.chip, active && styles.chipActive, locked && styles.chipLocked]}
                onPress={() => { if (!locked) onToggleDivision(division.id); }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {division.name}{locked ? ' (main)' : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : (
        <Text style={styles.hint}>{divisionName(lockedDivisionId)}</Text>
      )}
      {canChooseDivisions ? (
        <Text style={styles.hint}>Pick one or more divisions. The main division cannot be removed.</Text>
      ) : null}

      <Text style={styles.label}>ASSIGN TO</Text>
      {!selectedDivisionIds.length ? (
        <Text style={styles.hint}>Choose a division first.</Text>
      ) : null}
      {selectedDivisionIds.map((divisionId) => {
        const people = peopleByDivision[divisionId];
        const whole = wholeDivisionIds.includes(divisionId);
        const picked = people ? people.filter((person) => whole || selectedUserIds.includes(person.userId)).length : 0;
        const coordinators = (people ?? []).filter((person) => person.role === 'coordinator');
        const allCoordinatorsPicked = coordinators.length > 0
          && coordinators.every((person) => whole || selectedUserIds.includes(person.userId));
        return (
          <View key={divisionId} style={styles.divisionCard}>
            <View style={styles.divisionHeader}>
              <Text style={styles.divisionTitle}>{divisionName(divisionId)}</Text>
              <Text style={styles.divisionCount}>
                {people ? `${picked}/${people.length} selected` : 'Loading…'}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.row}
              onPress={() => onToggleWholeDivision(divisionId)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: whole }}
            >
              <Checkbox checked={whole} />
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>Whole division</Text>
                <Text style={styles.rowSub}>New members who join this division get the task automatically.</Text>
              </View>
            </TouchableOpacity>

            {coordinators.length ? (
              <TouchableOpacity
                style={[styles.quickButton, whole && styles.quickButtonDisabled]}
                disabled={whole}
                onPress={() => onToggleRole(divisionId, 'coordinator')}
                accessibilityRole="button"
              >
                <Text style={styles.quickButtonText}>
                  {allCoordinatorsPicked ? 'Unselect coordinators' : 'Select coordinators only'}
                </Text>
              </TouchableOpacity>
            ) : null}

            {people && !people.length ? <Text style={styles.hint}>No active members in this division.</Text> : null}
            {(people ?? []).map((person) => {
              const checked = whole || selectedUserIds.includes(person.userId);
              return (
                <TouchableOpacity
                  key={person.userId}
                  style={[styles.row, whole && styles.rowDisabled]}
                  disabled={whole}
                  onPress={() => onToggleUser(person.userId)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked, disabled: whole }}
                >
                  <Checkbox checked={checked} disabled={whole} />
                  <View style={styles.rowCopy}>
                    <Text style={styles.rowTitle}>
                      {person.name}{person.role === 'coordinator' ? '  ·  Coordinator' : ''}
                    </Text>
                    {person.email ? <Text style={styles.rowSub}>{person.email}</Text> : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  label: { color: colors.muted, fontSize: 10, fontWeight: '800', marginTop: 15, marginBottom: 7 },
  hint: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingVertical: 8, paddingHorizontal: 11, borderRadius: 14 },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipLocked: { opacity: 0.85 },
  chipText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  chipTextActive: { color: colors.surface },
  divisionCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 12, marginBottom: 10 },
  divisionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  divisionTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
  divisionCount: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  rowDisabled: { opacity: 0.6 },
  rowCopy: { flex: 1, marginLeft: 10 },
  rowTitle: { color: colors.text, fontSize: 12, fontWeight: '700' },
  rowSub: { color: colors.muted, fontSize: 10, marginTop: 2 },
  checkbox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  checkboxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkboxDisabled: { opacity: 0.7 },
  checkmark: { color: colors.surface, fontSize: 13, fontWeight: '800', lineHeight: 15 },
  quickButton: { alignSelf: 'flex-start', backgroundColor: colors.primarySoft, borderRadius: 12, paddingVertical: 6, paddingHorizontal: 10, marginTop: 2, marginBottom: 4 },
  quickButtonDisabled: { opacity: 0.5 },
  quickButtonText: { color: colors.primary, fontSize: 10, fontWeight: '800' },
});