import { supabase } from '../../../lib/supabase';
import { DivisionTask, TaskAssigneeInfo, TaskDivisionInfo, TaskStatus } from '../types';

export interface TaskAssignmentInfo {
  assignees: TaskAssigneeInfo[];
  divisions: TaskDivisionInfo[];
  completedCount: number;
  totalCount: number;
}

/**
 * Loads recipients (task_assignees) and covered divisions (task_divisions) for many tasks.
 * Row level security decides what the signed-in user may see.
 */
export async function loadTaskAssignments(taskIds: string[]): Promise<{
  data: Map<string, TaskAssignmentInfo>;
  error: string | null;
}> {
  const result = new Map<string, TaskAssignmentInfo>();
  if (!taskIds.length) return { data: result, error: null };

  const [assigneeResult, divisionResult] = await Promise.all([
    supabase
      .from('task_assignees')
      .select('task_id, user_id, division_id, via_division_id, status, progress_update')
      .in('task_id', taskIds),
    supabase
      .from('task_divisions')
      .select('task_id, division_id, include_all')
      .in('task_id', taskIds),
  ]);
  if (assigneeResult.error || divisionResult.error) {
    return {
      data: result,
      error: assigneeResult.error?.message ?? divisionResult.error?.message ?? 'Could not load task recipients.',
    };
  }

  const assigneeRows = assigneeResult.data ?? [];
  const divisionRows = divisionResult.data ?? [];
  const userIds = [...new Set(assigneeRows.map((row) => row.user_id as string))];
  const divisionIds = [...new Set([
    ...assigneeRows.map((row) => row.division_id as string),
    ...divisionRows.map((row) => row.division_id as string),
  ])];

  const [profileResult, divisionNameResult] = await Promise.all([
    userIds.length
      ? supabase.from('profiles').select('id, full_name, email').in('id', userIds)
      : Promise.resolve({ data: [], error: null }),
    divisionIds.length
      ? supabase.from('divisions').select('id, name').in('id', divisionIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (profileResult.error || divisionNameResult.error) {
    return {
      data: result,
      error: profileResult.error?.message ?? divisionNameResult.error?.message ?? 'Could not load task recipients.',
    };
  }

  const profileById = new Map((profileResult.data ?? []).map((profile) => [profile.id as string, profile]));
  const divisionNameById = new Map((divisionNameResult.data ?? []).map((division) => [
    division.id as string,
    division.name as string,
  ]));

  taskIds.forEach((taskId) => {
    const assignees: TaskAssigneeInfo[] = assigneeRows
      .filter((row) => row.task_id === taskId)
      .map((row) => {
        const profile = profileById.get(row.user_id as string);
        return {
          userId: row.user_id as string,
          name: profile?.full_name || profile?.email || 'Member',
          email: profile?.email ?? '',
          divisionId: row.division_id as string,
          viaDivisionId: (row.via_division_id as string | null) ?? null,
          status: row.status as TaskStatus,
          progressUpdate: (row.progress_update as string) ?? '',
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    const divisions: TaskDivisionInfo[] = divisionRows
      .filter((row) => row.task_id === taskId)
      .map((row) => ({
        id: row.division_id as string,
        name: divisionNameById.get(row.division_id as string) ?? 'Division',
        includeAll: Boolean(row.include_all),
      }));
    result.set(taskId, {
      assignees,
      divisions,
      completedCount: assignees.filter((item) => item.status === 'completed').length,
      totalCount: assignees.length,
    });
  });

  return { data: result, error: null };
}

/** "Ani, Budi +2" or "Unassigned". */
export function summarizeAssignees(assignees: TaskAssigneeInfo[], limit = 2): string {
  if (!assignees.length) return 'Unassigned';
  const shown = assignees.slice(0, limit).map((item) => item.name);
  const rest = assignees.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} +${rest}` : shown.join(', ');
}

/** "5/10 completed", or an empty string when nobody is assigned. */
export function progressLabel(task: Pick<DivisionTask, 'completed_count' | 'total_count'>): string {
  const total = task.total_count ?? 0;
  if (!total) return '';
  return `${task.completed_count ?? 0}/${total} completed`;
}

/** Status shown to the signed-in user: their own status if they are a recipient, else the task status. */
export function effectiveStatus(task: Pick<DivisionTask, 'status' | 'my_status'>): TaskStatus {
  return task.my_status ?? task.status;
}