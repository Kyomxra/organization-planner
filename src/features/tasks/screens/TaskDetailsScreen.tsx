import React, { useEffect, useRef, useState } from 'react';
import { useMemo } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { formatLocalDate, isValidLocalDate } from '../../../lib/date';
import { supabase } from '../../../lib/supabase';
import { showMessage, showToast } from '../../auth/utils/feedback';
import { DivisionTask, TaskAssigneeInfo, TaskPriority, TaskStatus } from '../types';
import { PickerPerson, TaskAssigneePicker } from '../components/TaskAssigneePicker';
import { loadTaskAssignments } from '../lib/taskAssignments';

interface TaskDetailsScreenProps {
  organizationId: string;
  divisionId: string | null;
  task: DivisionTask | null;
  readOnly?: boolean;
  memberMode?: boolean;
  canChooseDivision?: boolean;
  onBack: () => void;
  onSaved: () => void;
}

const priorities: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];
const statuses: TaskStatus[] = ['pending', 'ongoing', 'completed'];
const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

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

function BackButton({ onPress }: { onPress: () => void }) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <TouchableOpacity
      style={styles.backButton}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Go back"
      hitSlop={8}
    >
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path
          d="M15 18L9 12L15 6"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </TouchableOpacity>
  );
}

export function TaskDetailsScreen({
  organizationId,
  divisionId,
  task,
  readOnly = false,
  memberMode = false,
  canChooseDivision = false,
  onBack,
  onSaved,
}: TaskDetailsScreenProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [instructions, setInstructions] = useState(task?.instructions ?? '');
  const [dueDate, setDueDate] = useState(task?.due_at?.slice(0, 10) ?? '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'medium');
  const [status, setStatus] = useState<TaskStatus>(task?.my_status ?? task?.status ?? 'pending');
  const [memberProgress, setMemberProgress] = useState(task?.my_progress_update ?? task?.progress_update ?? '');
  const primaryDivisionId = task?.division_id ?? divisionId ?? '';
  const [divisions, setDivisions] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedDivisionIds, setSelectedDivisionIds] = useState<string[]>(
    primaryDivisionId ? [primaryDivisionId] : [],
  );
  const [wholeDivisionIds, setWholeDivisionIds] = useState<string[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [peopleByDivision, setPeopleByDivision] = useState<Record<string, PickerPerson[]>>({});
  const [assignments, setAssignments] = useState<{
    assignees: TaskAssigneeInfo[];
    completedCount: number;
    totalCount: number;
  } | null>(null);
  const loadedDivisionIds = useRef(new Set<string>());
  const [isSaving, setIsSaving] = useState(false);
  const [isCalendarVisible, setIsCalendarVisible] = useState(false);

  const [calendarMonth, setCalendarMonth] = useState(() => {
    const initialDate = task?.due_at
      ? new Date(`${task.due_at.slice(0, 10)}T12:00:00`)
      : new Date();

    return Number.isNaN(initialDate.getTime()) ? new Date() : initialDate;
  });

  const todayDate = formatLocalDate(new Date());
  const currentMonth = new Date();

  const isPreviousMonthDisabled =
    calendarMonth.getFullYear() < currentMonth.getFullYear()
    || (
      calendarMonth.getFullYear() === currentMonth.getFullYear()
      && calendarMonth.getMonth() <= currentMonth.getMonth()
    );

  const openCalendar = () => {
    const initialDate = dueDate ? new Date(`${dueDate}T12:00:00`) : new Date();

    const dateToShow =
      !Number.isNaN(initialDate.getTime()) && dueDate >= todayDate
        ? initialDate
        : new Date();

    setCalendarMonth(new Date(dateToShow.getFullYear(), dateToShow.getMonth(), 1));
    setIsCalendarVisible(true);
  };

  const chooseDeadline = (day: number) => {
    const selectedDate = toLocalDateString(
      calendarMonth.getFullYear(),
      calendarMonth.getMonth(),
      day
    );

    if (selectedDate < todayDate) return;

    setDueDate(selectedDate);
    setIsCalendarVisible(false);
  };

  const calendarDays = getCalendarDays(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth()
  );

  // Recipients and covered divisions of an existing task.
  useEffect(() => {
    if (!task) return;
    let active = true;
    const loadAssignments = async () => {
      const result = await loadTaskAssignments([task.id]);
      if (!active) return;
      if (result.error) {
        showMessage('Could not load task recipients', result.error);
        return;
      }
      const info = result.data.get(task.id);
      if (!info) return;
      setAssignments({
        assignees: info.assignees,
        completedCount: info.completedCount,
        totalCount: info.totalCount,
      });
      setSelectedUserIds(info.assignees.map((item) => item.userId));
      setWholeDivisionIds(info.divisions.filter((item) => item.includeAll).map((item) => item.id));
      if (canChooseDivision) {
        setSelectedDivisionIds((current) => [
          ...new Set([...current, ...info.divisions.map((item) => item.id)]),
        ]);
      }
      if (memberMode) {
        const { data: authData } = await supabase.auth.getUser();
        const mine = info.assignees.find((item) => item.userId === authData.user?.id);
        if (active && mine) {
          setStatus(mine.status);
          setMemberProgress(mine.progressUpdate);
        }
      }
    };
    void loadAssignments().catch((error: unknown) => {
      if (active) {
        showMessage(
          'Could not load task recipients',
          error instanceof Error ? error.message : 'Could not connect to Supabase.',
        );
      }
    });
    return () => { active = false; };
  }, [task?.id, canChooseDivision, memberMode]);

  // All divisions of the organization (names for the picker).
  useEffect(() => {
    if (readOnly || (memberMode && task)) return;
    let active = true;
    const loadDivisions = async () => {
      const { data, error } = await supabase
        .from('divisions')
        .select('id, name')
        .eq('organization_id', organizationId)
        .order('name');
      if (!active) return;
      if (error) {
        showMessage('Could not load divisions', error.message);
        return;
      }
      setDivisions(data ?? []);
    };
    void loadDivisions();
    return () => { active = false; };
  }, [organizationId, readOnly, memberMode, task]);

  // Members and coordinators of every selected division (loaded once per division).
  useEffect(() => {
    if (readOnly || (memberMode && task)) return;
    const missing = selectedDivisionIds.filter((id) => !loadedDivisionIds.current.has(id));
    if (!missing.length) return;
    missing.forEach((id) => loadedDivisionIds.current.add(id));
    const loadPeople = async () => {
      const { data: rows, error } = await supabase
        .from('organization_members')
        .select('user_id, role, division_id')
        .eq('organization_id', organizationId)
        .in('division_id', missing)
        .eq('status', 'active')
        .in('role', ['member', 'coordinator']);
      if (error) {
        missing.forEach((id) => loadedDivisionIds.current.delete(id));
        showMessage('Could not load division members', error.message);
        return;
      }
      const userIds = [...new Set((rows ?? []).map((row) => row.user_id as string))];
      const { data: profiles, error: profilesError } = userIds.length
        ? await supabase.from('profiles').select('id, full_name, email').in('id', userIds)
        : { data: [], error: null };
      if (profilesError) {
        missing.forEach((id) => loadedDivisionIds.current.delete(id));
        showMessage('Could not load division member profiles', profilesError.message);
        return;
      }
      const profileById = new Map((profiles ?? []).map((profile) => [profile.id as string, profile]));
      setPeopleByDivision((current) => {
        const next = { ...current };
        missing.forEach((divisionId) => {
          next[divisionId] = (rows ?? [])
            .filter((row) => row.division_id === divisionId)
            .map((row) => {
              const profile = profileById.get(row.user_id as string);
              return {
                userId: row.user_id as string,
                name: profile?.full_name || profile?.email || 'Member',
                email: profile?.email ?? '',
                role: row.role as PickerPerson['role'],
              };
            })
            .sort((a, b) => a.name.localeCompare(b.name));
        });
        return next;
      });
    };
    void loadPeople().catch((error: unknown) => {
      missing.forEach((id) => loadedDivisionIds.current.delete(id));
      showMessage(
        'Could not load division members',
        error instanceof Error ? error.message : 'Could not connect to Supabase.',
      );
    });
  }, [selectedDivisionIds, organizationId, readOnly, memberMode, task]);

  const toggleDivision = (id: string) => {
    if (selectedDivisionIds.includes(id)) {
      const people = new Set((peopleByDivision[id] ?? []).map((person) => person.userId));
      setSelectedDivisionIds((current) => current.filter((item) => item !== id));
      setWholeDivisionIds((current) => current.filter((item) => item !== id));
      setSelectedUserIds((current) => current.filter((userId) => !people.has(userId)));
    } else {
      setSelectedDivisionIds((current) => [...current, id]);
    }
  };

  const toggleWholeDivision = (id: string) => {
    if (wholeDivisionIds.includes(id)) {
      // Turning "whole division" off keeps everyone selected, so nothing changes unexpectedly.
      const people = (peopleByDivision[id] ?? []).map((person) => person.userId);
      setWholeDivisionIds((current) => current.filter((item) => item !== id));
      setSelectedUserIds((current) => [...new Set([...current, ...people])]);
    } else {
      setWholeDivisionIds((current) => [...current, id]);
    }
  };

  const toggleRole = (id: string, role: PickerPerson['role']) => {
    const ids = (peopleByDivision[id] ?? []).filter((person) => person.role === role).map((person) => person.userId);
    setSelectedUserIds((current) => (
      ids.every((userId) => current.includes(userId))
        ? current.filter((userId) => !ids.includes(userId))
        : [...new Set([...current, ...ids])]
    ));
  };

  const toggleUser = (userId: string) => {
    setSelectedUserIds((current) => (
      current.includes(userId) ? current.filter((item) => item !== userId) : [...current, userId]
    ));
  };

  // Writes divisions and recipients to Supabase. Returns an error message or null.
  const syncAssignments = async (taskId: string, mainDivisionId: string): Promise<string | null> => {
    const wholeSet = new Set(wholeDivisionIds);

    const { data: existingDivisions, error: divisionError } = await supabase
      .from('task_divisions')
      .select('division_id, include_all')
      .eq('task_id', taskId);
    if (divisionError) return divisionError.message;
    const existingDivisionMap = new Map(
      (existingDivisions ?? []).map((row) => [row.division_id as string, Boolean(row.include_all)]),
    );

    // Coordinators may only change their own (main) division.
    const editableDivisionIds = canChooseDivision
      ? selectedDivisionIds
      : selectedDivisionIds.filter((id) => id === mainDivisionId);
    for (const divisionId of editableDivisionIds) {
      const wanted = wholeSet.has(divisionId);
      if (!existingDivisionMap.has(divisionId)) {
        const { error } = await supabase
          .from('task_divisions')
          .insert({ task_id: taskId, division_id: divisionId, include_all: wanted });
        if (error) return error.message;
      } else if (existingDivisionMap.get(divisionId) !== wanted) {
        const { error } = await supabase
          .from('task_divisions')
          .update({ include_all: wanted })
          .eq('task_id', taskId)
          .eq('division_id', divisionId);
        if (error) return error.message;
      }
    }

    if (canChooseDivision) {
      for (const divisionId of existingDivisionMap.keys()) {
        if (selectedDivisionIds.includes(divisionId) || divisionId === mainDivisionId) continue;
        const { error: removeRowsError } = await supabase
          .from('task_assignees')
          .delete()
          .eq('task_id', taskId)
          .eq('division_id', divisionId);
        if (removeRowsError) return removeRowsError.message;
        const { error: removeDivisionError } = await supabase
          .from('task_divisions')
          .delete()
          .eq('task_id', taskId)
          .eq('division_id', divisionId);
        if (removeDivisionError) return removeDivisionError.message;
      }
    }

    // Individual recipients. Rows of people who are not listed (for example, no longer active)
    // are left alone.
    const { data: rows, error: rowsError } = await supabase
      .from('task_assignees')
      .select('user_id, division_id, via_division_id')
      .eq('task_id', taskId);
    if (rowsError) return rowsError.message;
    const existingRows = rows ?? [];
    const listedUserIds = new Set(
      Object.values(peopleByDivision).flat().map((person) => person.userId),
    );
    const selected = new Set(selectedUserIds);
    const existingUserIds = new Set(existingRows.map((row) => row.user_id as string));

    const toAdd = selectedUserIds.filter((userId) => listedUserIds.has(userId) && !existingUserIds.has(userId));
    const toRemove = existingRows
      .filter((row) => (
        listedUserIds.has(row.user_id as string)
        && !selected.has(row.user_id as string)
        && !(row.via_division_id && wholeSet.has(row.via_division_id as string))
      ))
      .map((row) => row.user_id as string);

    if (toAdd.length) {
      const { error } = await supabase
        .from('task_assignees')
        .insert(toAdd.map((userId) => ({ task_id: taskId, user_id: userId })));
      if (error) return error.message;
    }
    if (toRemove.length) {
      const { error } = await supabase
        .from('task_assignees')
        .delete()
        .eq('task_id', taskId)
        .in('user_id', toRemove);
      if (error) return error.message;
    }
    return null;
  };

  const save = async () => {
    if (readOnly) return;

    if (!title.trim()) {
      showMessage('Task title required', 'Enter a title for this task.');
      return;
    }

    if (dueDate && !isValidLocalDate(dueDate)) {
      showMessage('Invalid deadline', 'Use a valid YYYY-MM-DD date.');
      return;
    }

    const originalDueDate = task?.due_at?.slice(0, 10) ?? '';

    if (dueDate && dueDate < todayDate && dueDate !== originalDueDate) {
      showMessage(
        'Past dates unavailable',
        'Choose today or a future date for this task deadline.'
      );
      return;
    }

    if (!selectedDivisionIds.length) {
      showMessage('Division required', 'Choose at least one division for this task.');
      return;
    }

    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      showToast(
        'error',
        'Could not save task',
        userError?.message ?? 'Sign in again and retry.'
      );
      return;
    }

    setIsSaving(true);

    // The main division is the one the task was created with. Status is calculated from
    // the recipients, and recipients are saved separately (task_assignees).
    const mainDivisionId = task?.division_id ?? selectedDivisionIds[0];
    const taskData = {
      organization_id: organizationId,
      division_id: mainDivisionId,
      title: title.trim(),
      description: description.trim(),
      instructions: instructions.trim(),
      due_at: dueDate || null,
      priority,
    };

    const result = task
      ? await supabase
          .from('tasks')
          .update(taskData)
          .eq('id', task.id)
          .select('id')
          .maybeSingle()
      : await supabase
          .from('tasks')
          .insert({ ...taskData, created_by: user.id })
          .select('id')
          .single();

    if (result.error) {
      setIsSaving(false);
      showToast('error', 'Could not save task', result.error.message);
      return;
    }

    if (!result.data) {
      setIsSaving(false);
      showToast(
        'error',
        'Could not save task',
        'You may not have permission to change this task.'
      );
      return;
    }

    const assignmentError = await syncAssignments(result.data.id as string, mainDivisionId);
    setIsSaving(false);

    if (assignmentError) {
      showToast(
        'error',
        'Task saved, but recipients were not saved',
        assignmentError,
      );
      return;
    }

    showToast(
      'success',
      task ? 'Task updated' : 'Task created',
      task ? 'Your changes have been saved.' : 'The task was created successfully.'
    );

    onSaved();
  };

  const saveMemberProgress = async () => {
    if (!task || isSaving) return;

    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      showToast(
        'error',
        'Could not update task',
        userError?.message ?? 'Please sign in again.'
      );
      return;
    }

    setIsSaving(true);

    const { data, error } = await supabase
      .from('task_assignees')
      .update({
        status,
        progress_update: memberProgress.trim(),
      })
      .eq('task_id', task.id)
      .eq('user_id', user.id)
      .select('task_id')
      .maybeSingle();

    setIsSaving(false);

    if (error) {
      showToast('error', 'Could not update task', error.message);
      return;
    }

    if (!data) {
      showToast(
        'error',
        'Could not update task',
        'You may only update tasks assigned to your account.'
      );
      return;
    }

    showToast(
      'success',
      'Task updated',
      'Your task progress has been saved.'
    );

    onSaved();
  };

  const renderTeamProgress = (title: string) => (
    <>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.progressCard}>
        {!assignments || !assignments.totalCount ? (
          <Text style={styles.progressText}>No one is assigned yet.</Text>
        ) : (
          <>
            <Text style={styles.progressCounter}>
              {assignments.completedCount}/{assignments.totalCount} completed
            </Text>
            {assignments.assignees.map((item) => (
              <View key={item.userId} style={styles.assigneeRow}>
                <Text style={styles.assigneeName} numberOfLines={1}>{item.name}</Text>
                <Text
                  style={[
                    styles.assigneeStatus,
                    item.status === 'completed' && styles.assigneeStatusDone,
                  ]}
                >
                  {item.status}
                </Text>
              </View>
            ))}
          </>
        )}
      </View>
    </>
  );

  if (memberMode && task) {
    return (
      <View style={styles.root}>
        <View style={styles.header}>
          <BackButton onPress={onBack} />
          <Text style={styles.headerTitle}>My Task Details</Text>
          <View style={styles.spacer} />
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title}>{task.title}</Text>

          <Text style={styles.readOnlyDescription}>
            {task.description || 'No description provided.'}
          </Text>

          <View style={styles.readOnlyCard}>
            <Text style={styles.label}>TASK INFORMATION</Text>

            <Text style={styles.label}>OVERALL TASK STATUS</Text>
            <Text style={styles.readOnlyValue}>{task.status}</Text>

            <Text style={styles.label}>PRIORITY</Text>
            <Text style={styles.readOnlyValue}>{task.priority}</Text>

            <Text style={styles.label}>DEADLINE</Text>
            <Text style={styles.readOnlyValue}>{task.due_at || 'No deadline'}</Text>

            <Text style={styles.label}>DIVISION</Text>
            <Text style={styles.readOnlyValue}>
              {task.division_name || 'Division'}
            </Text>

            <Text style={styles.label}>INSTRUCTIONS</Text>
            <Text style={styles.readOnlyDescription}>
              {task.instructions || 'No additional instructions.'}
            </Text>
          </View>

          {renderTeamProgress('TEAM PROGRESS')}

          <Text style={styles.label}>UPDATE MY STATUS</Text>

          <View style={styles.chips}>
            {statuses.map((value) => (
              <TouchableOpacity
                key={value}
                style={[
                  styles.chip,
                  status === value && styles.chipActive,
                ]}
                onPress={() => setStatus(value)}
                disabled={isSaving}
              >
                <Text
                  style={[
                    styles.chipText,
                    status === value && styles.chipTextActive,
                  ]}
                >
                  {value}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            style={[
              styles.memberCheckButton,
              status === 'completed' && styles.memberCheckButtonActive,
            ]}
            onPress={() => setStatus('completed')}
            activeOpacity={0.8}
            disabled={isSaving}
          >
            <Text
              style={[
                styles.memberCheckText,
                status === 'completed' && styles.memberCheckTextActive,
              ]}
            >
              {status === 'completed' ? '✓ Task Completed' : '✓ Tandai Selesai'}
            </Text>
          </TouchableOpacity>

          <Text style={styles.label}>PROGRESS UPDATE</Text>

          <TextInput
            style={[styles.input, styles.multiline]}
            value={memberProgress}
            onChangeText={setMemberProgress}
            multiline
            placeholder="Write your task progress here..."
            placeholderTextColor={colors.muted}
            editable={!isSaving}
          />

          <TouchableOpacity
            style={styles.saveButton}
            disabled={isSaving}
            onPress={() => {
              void saveMemberProgress();
            }}
          >
            <Text style={styles.saveText}>
              {isSaving ? 'Saving...' : 'Save Progress'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  if (readOnly && task) {
    return (
      <View style={styles.root}>
        <View style={styles.header}>
          <BackButton onPress={onBack} />
          <Text style={styles.headerTitle}>Task Details</Text>
          <View style={styles.spacer} />
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>{task.title}</Text>

          <Text style={styles.readOnlyDescription}>
            {task.description || 'No description provided.'}
          </Text>

          <View style={styles.readOnlyCard}>
            <Text style={styles.label}>STATUS</Text>
            <Text style={styles.readOnlyValue}>{task.status}</Text>

            <Text style={styles.label}>PRIORITY</Text>
            <Text style={styles.readOnlyValue}>{task.priority}</Text>

            <Text style={styles.label}>DEADLINE</Text>
            <Text style={styles.readOnlyValue}>{task.due_at || 'No deadline'}</Text>

            <Text style={styles.label}>DIVISION</Text>
            <Text style={styles.readOnlyValue}>
              {task.division_name || 'Division'}
            </Text>

            {renderTeamProgress('ASSIGNED TO')}

            <Text style={styles.label}>INSTRUCTIONS</Text>
            <Text style={styles.readOnlyDescription}>
              {task.instructions || 'No additional instructions.'}
            </Text>

            {task.progress_update ? (
              <>
                <Text style={styles.label}>LATEST PROGRESS UPDATE</Text>
                <Text style={styles.readOnlyDescription}>
                  {task.progress_update}
                </Text>
              </>
            ) : null}
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <BackButton onPress={onBack} />
        <Text style={styles.headerTitle}>
          {task ? 'Task Details' : 'New Task'}
        </Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.label}>TASK TITLE</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="What needs to be done?"
        />

        <Text style={styles.label}>DESCRIPTION</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={description}
          onChangeText={setDescription}
          multiline
          placeholder="Task summary"
        />

        <Text style={styles.label}>INSTRUCTIONS</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={instructions}
          onChangeText={setInstructions}
          multiline
          placeholder="Additional instructions"
        />

        <Text style={styles.label}>DEADLINE</Text>

        <TouchableOpacity
          style={styles.deadlineButton}
          onPress={openCalendar}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Choose task deadline"
        >
          <Text
            style={[
              styles.deadlineText,
              !dueDate && styles.deadlinePlaceholder,
            ]}
          >
            {dueDate || 'Select date'}
          </Text>

          <Svg width={18} height={18} viewBox="0 0 24 24">
            <Rect
              x="3"
              y="4"
              width="18"
              height="18"
              rx="3"
              stroke={colors.primary}
              strokeWidth={2}
              fill="none"
            />
            <Path
              d="M16 2V6M8 2V6M3 10H21"
              stroke={colors.primary}
              strokeWidth={2}
              strokeLinecap="round"
            />
          </Svg>
        </TouchableOpacity>

        <Text style={styles.label}>PRIORITY</Text>

        <View style={styles.chips}>
          {priorities.map((value) => (
            <TouchableOpacity
              key={value}
              style={[
                styles.chip,
                priority === value && styles.chipActive,
              ]}
              onPress={() => setPriority(value)}
            >
              <Text
                style={[
                  styles.chipText,
                  priority === value && styles.chipTextActive,
                ]}
              >
                {value}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TaskAssigneePicker
          divisions={divisions}
          canChooseDivisions={canChooseDivision}
          lockedDivisionId={task ? task.division_id : primaryDivisionId}
          selectedDivisionIds={selectedDivisionIds}
          wholeDivisionIds={wholeDivisionIds}
          selectedUserIds={selectedUserIds}
          peopleByDivision={peopleByDivision}
          onToggleDivision={toggleDivision}
          onToggleWholeDivision={toggleWholeDivision}
          onToggleRole={toggleRole}
          onToggleUser={toggleUser}
        />

        {task ? renderTeamProgress('PROGRESS (EACH RECIPIENT HAS THEIR OWN STATUS)') : null}

        <TouchableOpacity
          style={styles.saveButton}
          disabled={isSaving}
          onPress={() => {
            void save();
          }}
        >
          <Text style={styles.saveText}>
            {isSaving ? 'Saving…' : 'Save task'}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal
        visible={isCalendarVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsCalendarVisible(false)}
      >
        <View style={styles.calendarOverlay}>
          <View style={styles.calendarCard}>
            <View style={styles.calendarMonthRow}>
              <TouchableOpacity
                style={[
                  styles.calendarArrow,
                  isPreviousMonthDisabled && styles.calendarArrowDisabled,
                ]}
                disabled={isPreviousMonthDisabled}
                onPress={() =>
                  setCalendarMonth(
                    (current) =>
                      new Date(
                        current.getFullYear(),
                        current.getMonth() - 1,
                        1
                      )
                  )
                }
                accessibilityRole="button"
                accessibilityLabel="Previous month"
              >
                <Svg width={16} height={16} viewBox="0 0 24 24">
                  <Path
                    d="M15 18L9 12L15 6"
                    stroke={colors.text}
                    strokeWidth={2.2}
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </TouchableOpacity>

              <Text style={styles.calendarMonthTitle}>
                {calendarMonth.toLocaleDateString(undefined, {
                  month: 'long',
                  year: 'numeric',
                })}
              </Text>

              <TouchableOpacity
                style={styles.calendarArrow}
                onPress={() =>
                  setCalendarMonth(
                    (current) =>
                      new Date(
                        current.getFullYear(),
                        current.getMonth() + 1,
                        1
                      )
                  )
                }
                accessibilityRole="button"
                accessibilityLabel="Next month"
              >
                <Svg width={16} height={16} viewBox="0 0 24 24">
                  <Path
                    d="M9 18L15 12L9 6"
                    stroke={colors.text}
                    strokeWidth={2.2}
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </TouchableOpacity>
            </View>

            <View style={styles.calendarWeekdays}>
              {weekdays.map((weekday, index) => (
                <Text
                  key={`${weekday}-${index}`}
                  style={styles.calendarWeekday}
                >
                  {weekday}
                </Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarDays.map((day, index) => {
                if (day === null) {
                  return (
                    <View
                      key={`empty-${index}`}
                      style={styles.calendarDayCell}
                    />
                  );
                }

                const dateValue = toLocalDateString(
                  calendarMonth.getFullYear(),
                  calendarMonth.getMonth(),
                  day
                );

                const isPast = dateValue < todayDate;
                const isSelected = dueDate === dateValue;

                return (
                  <TouchableOpacity
                    key={dateValue}
                    style={[
                      styles.calendarDayCell,
                      isPast && styles.calendarDayCellDisabled,
                    ]}
                    disabled={isPast}
                    onPress={() => chooseDeadline(day)}
                    accessibilityRole="button"
                    accessibilityLabel={dateValue}
                    accessibilityState={{
                      selected: isSelected,
                      disabled: isPast,
                    }}
                  >
                    <Text
                      style={[
                        styles.calendarDayText,
                        isSelected && styles.calendarDayTextSelected,
                        isPast && styles.calendarDayTextDisabled,
                      ]}
                    >
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.calendarFooter}>
              <TouchableOpacity
                onPress={() => {
                  setDueDate('');
                  setIsCalendarVisible(false);
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.calendarClearText}>Clear date</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.calendarCloseButton}
                onPress={() => setIsCalendarVisible(false)}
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

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingTop: 18,
      paddingBottom: 16,
      backgroundColor: colors.primaryDark,
    },
    backButton: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: 'rgba(255,255,255,0.14)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      color: '#FFFFFF',
      fontSize: 19,
      fontWeight: '800',
    },
    spacer: {
      width: 36,
      height: 36,
    },
    content: {
      padding: 20,
      paddingTop: 2,
      paddingBottom: 30,
    },
    label: {
      color: colors.muted,
      fontSize: 10,
      fontWeight: '800',
      marginTop: 15,
      marginBottom: 7,
    },
    input: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
      color: colors.text,
      fontSize: 13,
    },
    multiline: {
      minHeight: 70,
      textAlignVertical: 'top',
    },
    deadlineButton: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
    },
    deadlineText: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
    },
    deadlinePlaceholder: {
      color: colors.muted,
      fontWeight: '400',
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 7,
    },
    chip: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 8,
      paddingHorizontal: 11,
      borderRadius: 14,
    },
    chipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    chipText: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'capitalize',
    },
    chipTextActive: {
      color: colors.surface,
    },
    member: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 11,
      marginBottom: 7,
    },
    memberEmail: {
      color: colors.muted,
      fontSize: 10,
      marginTop: 3,
    },
    progressCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 12,
    },
    progressText: {
      color: colors.text,
      fontSize: 12,
      lineHeight: 18,
    },
    progressCounter: {
      color: colors.primary,
      fontSize: 13,
      fontWeight: '800',
      marginBottom: 6,
    },
    assigneeRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 4,
    },
    assigneeName: {
      flex: 1,
      color: colors.text,
      fontSize: 12,
      marginRight: 10,
    },
    assigneeStatus: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'capitalize',
    },
    assigneeStatusDone: {
      color: colors.success500,
    },
    title: {
      color: colors.text,
      fontSize: 21,
      fontWeight: '800',
      marginBottom: 8,
    },
    readOnlyCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      padding: 14,
      marginTop: 16,
    },
    readOnlyValue: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '700',
      textTransform: 'capitalize',
    },
    readOnlyDescription: {
      color: colors.text,
      fontSize: 12,
      lineHeight: 18,
    },
    saveButton: {
      backgroundColor: colors.primary,
      padding: 14,
      borderRadius: 13,
      alignItems: 'center',
      marginTop: 22,
    },
    saveText: {
      color: colors.surface,
      fontWeight: '800',
      fontSize: 13,
    },
    memberCheckButton: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.primary,
      padding: 14,
      borderRadius: 13,
      alignItems: 'center',
      marginTop: 15,
    },
    memberCheckButtonActive: {
      backgroundColor: colors.primary,
    },
    memberCheckText: {
      color: colors.primary,
      fontWeight: '800',
      fontSize: 13,
    },
    memberCheckTextActive: {
      color: colors.surface,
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
      marginBottom: 12,
    },
    calendarArrow: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    calendarArrowDisabled: {
      opacity: 0.4,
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
    calendarDayCellDisabled: {
      opacity: 0.45,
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
    calendarDayTextDisabled: {
      backgroundColor: colors.surfaceSubtle,
      color: colors.muted,
      fontWeight: '400',
    },
    calendarFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 10,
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
  });