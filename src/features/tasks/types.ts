export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'pending' | 'ongoing' | 'completed';

export interface TaskAssigneeInfo {
  userId: string;
  name: string;
  email: string;
  divisionId: string;
  viaDivisionId: string | null;
  status: TaskStatus;
  progressUpdate: string;
}

export interface TaskDivisionInfo {
  id: string;
  name: string;
  includeAll: boolean;
}

export interface DivisionTask {
  id: string;
  organization_id: string;
  division_id: string;
  division_name?: string;
  title: string;
  description: string;
  instructions: string;
  due_at: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  progress_update: string;
  assignee_user_id: string | null;
    assignee_name: string;
  updated_at: string;
  // Multi-assignee fields (filled by loadTaskAssignments)
  assignees?: TaskAssigneeInfo[];
  task_divisions?: TaskDivisionInfo[];
  completed_count?: number;
  total_count?: number;
  my_status?: TaskStatus;
  my_progress_update?: string;
}

export interface DivisionPerson {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  role: 'coordinator' | 'member' | 'executive';
  assignedTasks: number;
  completedTasks: number;
}
