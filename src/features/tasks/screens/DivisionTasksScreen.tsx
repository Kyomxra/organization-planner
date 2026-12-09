import React, { useCallback, useEffect, useState } from 'react';
import { useMemo } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { supabase } from '../../../lib/supabase';
import { confirmAction, showMessage, showToast } from '../../auth/utils/feedback';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { FilterPills } from '../../../components/FilterPills';
import { DivisionTask, TaskStatus } from '../types';
import { effectiveStatus, loadTaskAssignments, progressLabel, summarizeAssignees } from '../lib/taskAssignments';

interface DivisionTasksScreenProps {
  organizationId: string;
  divisionId: string | null;
  assignedToUserId?: string;
  canCreateTask?: boolean;
  canDeleteTask?: (task: DivisionTask) => boolean;
  screenTitle?: string;
  onBack?: () => void;
  onCreateTask?: () => void;
  onOpenTask: (task: DivisionTask) => void;
}

const filters: Array<TaskStatus | 'all'> = ['all', 'pending', 'ongoing', 'completed'];
const priorities: Array<DivisionTask['priority'] | 'all'> = ['all', 'low', 'medium', 'high', 'urgent'];

export function DivisionTasksScreen({
  organizationId,
  divisionId,
  assignedToUserId,
  canCreateTask = assignedToUserId === undefined,
  canDeleteTask,
  screenTitle,
  onBack,
  onCreateTask,
  onOpenTask,
}: DivisionTasksScreenProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [tasks, setTasks] = useState<DivisionTask[]>([]);
  const [activeFilter, setActiveFilter] = useState<TaskStatus | 'all'>('all');
  const [activePriority, setActivePriority] = useState<DivisionTask['priority'] | 'all'>('all');
  const [isPriorityFilterVisible, setIsPriorityFilterVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

    const loadTasks = useCallback(async () => {
    setIsLoading(true);
    let query = supabase
      .from('tasks')
      .select('id, organization_id, division_id, title, description, instructions, due_at, priority, status, progress_update, assignee_user_id, updated_at')
      .eq('organization_id', organizationId)
      .order('due_at', { ascending: true, nullsFirst: false });
    if (assignedToUserId !== undefined) {
      // Member view: tasks where this person is one of the recipients.
      const { data: recipientRows, error: recipientError } = await supabase
        .from('task_assignees')
        .select('task_id')
        .eq('user_id', assignedToUserId);
      if (recipientError) {
        showMessage('Could not load your tasks', recipientError.message);
        setIsLoading(false);
        return;
      }
      const recipientTaskIds = (recipientRows ?? []).map((row) => row.task_id as string);
      if (!recipientTaskIds.length) {
        setTasks([]);
        setIsLoading(false);
        return;
      }
      query = query.in('id', recipientTaskIds);
    } else if (divisionId) {
      query = query.eq('division_id', divisionId);
    }
    const { data, error } = await query;
    if (error) {
      showMessage(assignedToUserId ? 'Could not load your tasks' : 'Could not load division tasks', error.message);
      setIsLoading(false);
      return;
    }

    const divisionIds = [...new Set((data ?? []).map((task) => task.division_id))];
    const [assignmentResult, divisionResult, authResult] = await Promise.all([
      loadTaskAssignments((data ?? []).map((task) => task.id as string)),
      divisionIds.length
        ? supabase.from('divisions').select('id, name').in('id', divisionIds)
        : Promise.resolve({ data: [], error: null }),
      supabase.auth.getUser(),
    ]);
    if (assignmentResult.error || divisionResult.error) {
      showMessage(
        'Could not load task details',
        assignmentResult.error ?? divisionResult.error?.message ?? 'Could not load task details.',
      );
      setIsLoading(false);
      return;
    }
    const currentUserId = authResult.data.user?.id;
    const divisionNames = new Map((divisionResult.data ?? []).map((division) => [
      division.id,
      division.name,
    ]));
    setTasks((data ?? []).map((task) => {
      const info = assignmentResult.data.get(task.id as string);
      const mine = info?.assignees.find((item) => item.userId === currentUserId);
      return {
        ...task,
        priority: task.priority as DivisionTask['priority'],
        status: task.status as TaskStatus,
        division_name: divisionNames.get(task.division_id) ?? 'Division',
        assignee_name: summarizeAssignees(info?.assignees ?? []),
        assignees: info?.assignees ?? [],
        task_divisions: info?.divisions ?? [],
        completed_count: info?.completedCount ?? 0,
        total_count: info?.totalCount ?? 0,
        my_status: mine?.status,
        my_progress_update: mine?.progressUpdate,
      };
    }));
    setIsLoading(false);
  }, [assignedToUserId, divisionId, organizationId]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const visibleTasks = tasks.filter((task) =>
        (activeFilter === 'all' || effectiveStatus(task) === activeFilter)
    && (activePriority === 'all' || task.priority === activePriority)
  );
  const memberView = assignedToUserId !== undefined;
  const taskCountLabel = `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`;

  const deleteTask = async (task: DivisionTask) => {
    const { data, error } = await supabase
      .from('tasks')
      .delete()
      .eq('id', task.id)
      .eq('organization_id', organizationId)
      .select('id')
      .maybeSingle();
    if (error) {
      showToast('error', 'Could not delete task', error.message);
      return;
    }
    if (!data) {
      showToast('error', 'Could not delete task', 'You may not have permission to delete this task.');
      return;
    }
    setTasks((current) => current.filter((item) => item.id !== task.id));
    showToast('success', 'Task deleted', 'The task was deleted successfully.');
  };

  const confirmDeleteTask = (task: DivisionTask) => {
    confirmAction(
      'Delete task?',
      `Are you sure you want to delete "${task.title}"? This cannot be undone.`,
      () => { void deleteTask(task); },
      'Delete',
    );
  };

  return (
    <View style={styles.root}>
      <ScreenHeader
        title={screenTitle ?? (memberView ? 'My Tasks' : 'Division Tasks')}
        subtitle={taskCountLabel}
        onBack={onBack}
        variant="blue"
      />

      <View style={styles.pillsWrap}>
        <FilterPills
          selected={activeFilter}
          onSelect={setActiveFilter}
          items={filters.map((filter) => ({
            id: filter,
            label: filter === 'all' ? 'All' : filter.charAt(0).toUpperCase() + filter.slice(1),
          }))}
        />
      </View>
      <View style={styles.filterRow}>
        <Text style={styles.filterLabel}>Filter by priority</Text>
        <TouchableOpacity
          style={[styles.priorityFilterButton, activePriority !== 'all' && styles.priorityFilterButtonActive]}
          onPress={() => setIsPriorityFilterVisible(true)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Filter by priority, currently ${activePriority === 'all' ? 'any priority' : activePriority}`}
        >
          <Text style={[styles.priorityFilterText, activePriority !== 'all' && styles.priorityFilterTextActive]}>
            {activePriority === 'all' ? 'Any priority' : activePriority.charAt(0).toUpperCase() + activePriority.slice(1)}
          </Text>
          <Svg width={14} height={14} viewBox="0 0 24 24" style={styles.priorityFilterChevron}>
            <Path
              d="M6 9L12 15L18 9"
              fill="none"
              stroke={activePriority !== 'all' ? colors.primary : colors.muted}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </TouchableOpacity>
      </View>
      <ScrollView style={styles.taskScroll} contentContainerStyle={styles.list}>
        {isLoading ? <Text style={styles.empty}>Loading tasks…</Text> : null}
        {!isLoading && !visibleTasks.length ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>{memberView ? 'No assigned tasks' : 'No tasks here yet'}</Text>
            <Text style={styles.empty}>{memberView ? 'Tasks assigned to you will appear here.' : 'Create a task to get your division started.'}</Text>
          </View>
        ) : null}
        {visibleTasks.map((task) => (
          <View key={task.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <TouchableOpacity
                style={styles.taskMain}
                onPress={() => onOpenTask(task)}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={`Open task ${task.title}`}
              >
                <Text style={styles.taskTitle} numberOfLines={2}>{task.title}</Text>
                <Text style={[styles.priority, task.priority === 'urgent' && styles.urgent]}>
                  {task.priority.toUpperCase()}
                </Text>
              </TouchableOpacity>
              {canDeleteTask?.(task) ? (
                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={() => confirmDeleteTask(task)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${task.title}`}
                >
                  <Svg width={16} height={16} viewBox="0 0 24 24">
                    <Path
                      d="M3 6H5H21M8 6V4C8 3.4 8.4 3 9 3H15C15.6 3 16 3.4 16 4V6M19 6V20C19 20.6 18.6 21 18 21H6C5.4 21 5 20.6 5 20V6H19Z"
                      fill="none"
                      stroke={colors.muted}
                      strokeWidth={1.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                </TouchableOpacity>
              ) : null}
            </View>
            <TouchableOpacity onPress={() => onOpenTask(task)} activeOpacity={0.75}>
              <Text style={styles.description} numberOfLines={2}>{task.description || 'No description'}</Text>
              <View style={styles.metaRow}>
                                <Text style={styles.meta}>{effectiveStatus(task).toUpperCase()}</Text>
                <Text style={styles.meta}>{task.due_at ? `Due ${task.due_at}` : 'No deadline'}</Text>
              </View>
              <Text style={styles.assignee}>
                {(task.task_divisions?.length ?? 0) > 1
                  ? task.task_divisions?.map((item) => item.name).join(', ')
                  : task.division_name}
              </Text>
              <Text style={styles.assignee}>
                Assigned to {task.assignee_name}{progressLabel(task) ? `  ·  ${progressLabel(task)}` : ''}
              </Text>
              {task.my_progress_update ? <Text style={styles.progress} numberOfLines={2}>{task.my_progress_update}</Text> : null}
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>
      {canCreateTask && onCreateTask ? (
        <TouchableOpacity style={styles.addButton} onPress={onCreateTask}>
          <Text style={styles.addButtonText}>+ Create task</Text>
        </TouchableOpacity>
      ) : null}
      <Modal
        visible={isPriorityFilterVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsPriorityFilterVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setIsPriorityFilterVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Close priority filter"
          />
          <View style={styles.priorityFilterSheet}>
            {/* Drag Handle */}
            <View style={styles.handle} />
            <Text style={styles.priorityFilterTitle}>Filter by priority</Text>
            {priorities.map((priority) => (
              <TouchableOpacity
                key={priority}
                style={styles.priorityOption}
                onPress={() => {
                  setActivePriority(priority);
                  setIsPriorityFilterVisible(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: activePriority === priority }}
              >
                <View style={styles.priorityOptionLabel}>
                  {priority !== 'all' ? (
                    <View
                      style={[
                        styles.priorityDot,
                        priority === 'low' && styles.priorityDotLow,
                        priority === 'medium' && styles.priorityDotMedium,
                        priority === 'high' && styles.priorityDotHigh,
                        priority === 'urgent' && styles.priorityDotUrgent,
                      ]}
                    />
                  ) : null}
                  <Text style={[styles.priorityOptionText, activePriority === priority && styles.priorityOptionTextActive]}>
                    {priority === 'all' ? 'Any priority' : priority.charAt(0).toUpperCase() + priority.slice(1)}
                  </Text>
                </View>
                {activePriority === priority ? <Text style={styles.prioritySelectedMark}>✓</Text> : null}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  pillsWrap: { marginBottom: 4 },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  filterLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  priorityFilterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  priorityFilterButtonActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  priorityFilterText: { color: colors.text, fontWeight: '600', fontSize: 12 },
  priorityFilterTextActive: { color: colors.primary },
  priorityFilterChevron: { marginLeft: 8 },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.overlay,
  },
  priorityFilterSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 44 : 32,
    width: '100%',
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
    marginBottom: 14,
  },
  priorityFilterTitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 10 },
  priorityOption: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  priorityOptionLabel: { flexDirection: 'row', alignItems: 'center' },
  priorityOptionText: { color: colors.text, fontSize: 14, fontWeight: '500' },
  priorityOptionTextActive: { color: colors.primary, fontWeight: '700' },
  prioritySelectedMark: { color: colors.primary, fontSize: 16, fontWeight: '700' },
  priorityDot: { width: 8, height: 8, borderRadius: 4, marginRight: 10 },
  priorityDotLow: { backgroundColor: colors.success },
  priorityDotMedium: { backgroundColor: colors.warning },
  priorityDotHigh: { backgroundColor: colors.warning400 },
  priorityDotUrgent: { backgroundColor: colors.danger },
  taskScroll: { flex: 1 },
  list: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 24, gap: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  taskMain: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  taskTitle: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '700', letterSpacing: -0.2 },
  deleteButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  priority: {
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    fontSize: 10,
    fontWeight: '700',
    overflow: 'hidden',
  },
  urgent: { color: colors.danger, backgroundColor: colors.dangerSoft },
  description: { color: colors.textSecondary, fontSize: 13, marginTop: 8, lineHeight: 19 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  meta: { color: colors.muted, fontSize: 11, fontWeight: '600', textTransform: 'capitalize' },
  assignee: { color: colors.primary, fontSize: 12, fontWeight: '600', marginTop: 8 },
  progress: { color: colors.muted, fontSize: 12, marginTop: 6 },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyTitle: { color: colors.text, fontWeight: '700', fontSize: 15 },
  empty: { color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: 6 },
  addButton: {
    backgroundColor: colors.primary,
    marginHorizontal: 20,
    marginBottom: 20,
    marginTop: 4,
    borderRadius: 16,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: colors.primary,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  addButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});