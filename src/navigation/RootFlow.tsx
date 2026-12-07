
import React, { useEffect, useState } from 'react';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/ThemeContext';
import { useAuthFlow } from '../features/auth/hooks/useAuthFlow';
import { SplashScreen } from '../features/auth/screens/SplashScreen';
import { LoginScreen } from '../features/auth/screens/LoginScreen';
import { SignUpScreen } from '../features/auth/screens/SignUpScreen';
import { ForgotPasswordEmailScreen } from '../features/auth/screens/ForgotPasswordEmailScreen';
import { ForgotPasswordScreen } from '../features/auth/screens/ForgotPasswordScreen';
import { ResetPasswordScreen } from '../features/auth/screens/ResetPasswordScreen';
import { PasswordResetSuccessScreen } from '../features/auth/screens/PasswordResetSuccessScreen';
import { ToastHost } from '../features/auth/components/ToastHost';
import { ConfirmationHost } from '../features/auth/components/ConfirmationHost';

import { useOrganizationFlow } from '../features/organization/hooks/useOrganizationFlow';
import { OrganizationListScreen } from '../features/organization/screens/OrganizationListScreen';
import { CreateOrganizationScreen } from '../features/organization/screens/CreateOrganizationScreen';
import { OrganizationStatusModal } from '../features/organization/components/OrganizationStatusModal';
import { JoinOrganizationModal } from '../features/organization/components/JoinOrganizationModal';
import { OrganizationCreatedModal } from '../features/organization/components/OrganizationCreatedModal';
import { InvitesModal } from '../features/organization/components/InvitesModal';
import { DivisionManagementScreen } from '../features/organization/screens/DivisionManagementScreen';
import { Division, DivisionMember } from '../features/organization/types/division';

import { DashboardHomeScreen } from '../features/dashboard/screens/DashboardHomeScreen';
import { AlbumScreen } from '../features/album/screens/AlbumScreen';
import { CalendarScreen } from '../features/calendar/screens/CalendarScreen';
import { OrganizationBottomTabBar } from './OrganizationBottomTabBar';
import type { OrganizationTab } from './OrganizationBottomTabBar';
import { CalendarEvent, EventDraft } from '../features/calendar/types';
import { DivisionMembersScreen } from '../features/organization/screens/DivisionMembersScreen';
import { BudgetingScreen } from '../features/budgeting/screens/BudgetingScreen';
import { RundownListScreen } from '../features/rundown/screens/RundownListScreen';
import { RundownDetailsScreen } from '../features/rundown/screens/RundownDetailsScreen';
import { EditRundownScreen } from '../features/rundown/screens/EditRundownScreen';
import { SelectRundownScreen } from '../features/rundown/screens/SelectRundownScreen';
import { NotesListScreen } from '../features/notes/screens/NotesListScreen';
import { NewNoteScreen } from '../features/notes/screens/NewNoteScreen';
import { VoiceNoteScreen } from '../features/notes/screens/VoiceNoteScreen';
import { VoiceNoteReviewScreen } from '../features/notes/screens/VoiceNoteReviewScreen';
import { NoteTypeModal } from '../features/notes/components/NoteTypeModal';
import { NoteItem } from '../features/notes/types';
import type { VoiceNoteSummary } from '../features/notes/services/aiVoiceNoteService';
import { NotificationScreen } from '../features/notifications/screens/NotificationScreen';
import { ProfileScreen } from '../features/profile/screens/ProfileScreen';
import { DivisionTasksScreen } from '../features/tasks/screens/DivisionTasksScreen';
import { TaskDetailsScreen } from '../features/tasks/screens/TaskDetailsScreen';
import { DivisionTask } from '../features/tasks/types';
import { showMessage, showToast } from '../features/auth/utils/feedback';
import { Rundown } from '../features/rundown/types';
import { linkRundownToEvent } from '../features/rundown/utils/linkRundownToEvent';
import { supabase } from '../lib/supabase';

type DivisionRow = {
  id: string;
  name: string;
};

type OrganizationMemberRow = {
  id: string;
  user_id: string;
  division_id: string | null;
  role: string;
};

type ProfileRow = {
  id: string;
  full_name: string | null;
  email: string | null;
};

type ActiveView =
  | 'org-list'
  | 'create-org'
  | 'dashboard'
  | 'coordinator-home'
  | 'coordinator-tasks'
  | 'coordinator-members'
  | 'coordinator-task-edit'
  | 'member-home'
  | 'member-tasks'
  | 'member-task-details'
  | 'member-division'
  | 'organization-tasks'
  | 'task-details'
  | 'divisions'
  | 'calendar'
  | 'album'
  | 'budgeting'
  | 'budgeting-add-expense'
  | 'rundown-list'
  | 'rundown-details'
  | 'rundown-edit'
  | 'rundown-select'
  | 'notes-list'
  | 'notes-new'
  | 'notes-voice'
  | 'notes-voice-review'
  | 'notifications'
  | 'profile';

export function RootFlow() {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const auth = useAuthFlow();
  const org = useOrganizationFlow();

  const [activeView, setActiveView] = useState<ActiveView>('org-list');
  const [profileReturnView, setProfileReturnView] = useState<'org-list' | 'dashboard' | 'calendar' | 'divisions'>('org-list');
  const [isInvitesModalVisible, setIsInvitesModalVisible] = useState(false);
  const [selectedRundown, setSelectedRundown] = useState<Rundown | null>(null);
  const [rundownReturnView, setRundownReturnView] = useState<'calendar' | 'rundown-list'>('rundown-list');
  const [editingCalendarEvent, setEditingCalendarEvent] = useState<CalendarEvent | null>(null);
  const [eventDraft, setEventDraft] = useState<EventDraft | null>(null);
  const [selectedTask, setSelectedTask] = useState<DivisionTask | null>(null);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [assignedDivisionName, setAssignedDivisionName] = useState('');
  const [showNoteTypeModal, setShowNoteTypeModal] = useState(false);
  const [voiceNoteSummary, setVoiceNoteSummary] = useState<VoiceNoteSummary | null>(null);
  const [voiceNoteTranscript, setVoiceNoteTranscript] = useState('');

  const selectedOrg = org.selectedOrg;

  const [divisions, setDivisions] = useState<Division[]>([]);
  const [divisionMembers, setDivisionMembers] = useState<DivisionMember[]>([]);

  const navigateTo = (view: ActiveView) => {
    setActiveView(view);
  };

  const isCoordinator = selectedOrg?.role === 'Coordinator';
  const isMember = selectedOrg?.role === 'Participant';
  const isExecutive = selectedOrg?.role === 'Executive';

  const noteRole = selectedOrg?.role === 'Coordinator'
    ? 'coordinator'
    : selectedOrg?.role === 'Participant'
      ? 'member'
      : 'executive';

  useEffect(() => {
    if (!selectedOrg?.divisionId) {
      setAssignedDivisionName('');
      return;
    }

    let active = true;

    const loadAssignedDivision = async () => {
      const { data, error } = await supabase
        .from('divisions')
        .select('name')
        .eq('id', selectedOrg.divisionId)
        .maybeSingle();

      if (!active) return;

      if (error) {
        showMessage('Could not load assigned division', error.message);
        return;
      }

      setAssignedDivisionName(data?.name ?? '');
    };

    void loadAssignedDivision();

    return () => {
      active = false;
    };
  }, [selectedOrg?.divisionId]);

  useEffect(() => {
    if (activeView === 'coordinator-home' || activeView === 'member-home') {
      setActiveView('dashboard');
      return;
    }

    if (activeView === 'coordinator-members' || activeView === 'member-division') {
      setActiveView('divisions');
      return;
    }

    if (activeView === 'coordinator-tasks' || activeView === 'member-tasks') {
      setActiveView('organization-tasks');
      return;
    }

    if (activeView === 'coordinator-task-edit' && !isCoordinator && !isExecutive) {
      setActiveView('dashboard');
      return;
    }

    if (activeView === 'member-task-details' && !isMember && !isCoordinator) {
      setActiveView('dashboard');
      return;
    }

    if (activeView === 'budgeting-add-expense' && isMember) {
      setActiveView('budgeting');
      return;
    }

    if (activeView === 'rundown-select' && !isExecutive) {
      setActiveView('calendar');
      return;
    }

    if (activeView === 'rundown-edit' && (isMember || (isCoordinator && selectedRundown))) {
      setActiveView(isCoordinator && selectedRundown ? 'rundown-details' : 'rundown-list');
      return;
    }

    if (
      (activeView === 'notes-voice' || activeView === 'notes-voice-review')
      && isMember
    ) {
      setActiveView('notes-list');
    }
  }, [activeView, isCoordinator, isExecutive, isMember, selectedRundown]);

  useEffect(() => {
    if (auth.isAuthenticated || auth.isRecovering) return;

    setActiveView('org-list');
    setSelectedRundown(null);
    setRundownReturnView('rundown-list');
    setEditingCalendarEvent(null);
    setEventDraft(null);
    setSelectedTask(null);
    setEditingNote(null);
    setShowNoteTypeModal(false);
    setVoiceNoteSummary(null);
    setVoiceNoteTranscript('');
    setIsInvitesModalVisible(false);
  }, [auth.isAuthenticated, auth.isRecovering]);

  useEffect(() => {
    if (activeView !== 'divisions' || !selectedOrg) return;

    let active = true;

    const loadDivisionData = async () => {
      const [divisionResult, memberResult] = await Promise.all([
        supabase
          .from('divisions')
          .select('id, name')
          .eq('organization_id', selectedOrg.id)
          .order('name'),

        supabase
          .from('organization_members')
          .select('id, user_id, division_id, role')
          .eq('organization_id', selectedOrg.id)
          .eq('status', 'active'),
      ]);

      if (!active) return;

      if (divisionResult.error || memberResult.error) {
        const error = divisionResult.error ?? memberResult.error;

        showMessage(
          'Could not load divisions',
          error?.message ?? 'Could not load organization data.',
        );

        return;
      }

      const memberRows = (memberResult.data ?? []) as unknown as OrganizationMemberRow[];
      const divisionRows = (divisionResult.data ?? []) as unknown as DivisionRow[];

      const memberIds = memberRows.map(
        (member: OrganizationMemberRow) => member.user_id,
      );

      const { data: profiles, error: profilesError } = memberIds.length
        ? await supabase
            .from('profiles')
            .select('id, full_name, email')
            .in('id', memberIds)
        : { data: [], error: null };

      if (!active) return;

      if (profilesError) {
        showMessage('Could not load members', profilesError.message);
        return;
      }

      const profileRows = (profiles ?? []) as unknown as ProfileRow[];

      const profilesById = new Map<string, ProfileRow>(
        profileRows.map(
          (profile: ProfileRow): [string, ProfileRow] => [profile.id, profile],
        ),
      );

      const divisionPalette = [colors.primary, colors.primaryDark];

      setDivisions(
        divisionRows.map((division: DivisionRow, index: number) => ({
          id: division.id,
          name: division.name,
          color: divisionPalette[index % divisionPalette.length],
          backgroundColor: index % 2 === 0
            ? colors.primarySoft
            : colors.secondarySoft,
        })),
      );

      setDivisionMembers(
        memberRows.map((member: OrganizationMemberRow) => {
          const profile = profilesById.get(member.user_id);

          return {
            id: member.id,
            name: profile?.full_name || profile?.email || 'Member',
            email: profile?.email ?? '',
            role: member.role === 'coordinator'
              ? 'Coordinator'
              : member.role === 'executive'
                ? 'Executive'
                : 'Member',
            divisionId: member.division_id,
          };
        }),
      );
    };

    void loadDivisionData().catch((error: unknown) => {
      if (!active) return;

      showMessage(
        'Could not load divisions',
        error instanceof Error
          ? error.message
          : 'Could not connect to Supabase.',
      );
    });

    return () => {
      active = false;
    };
  }, [activeView, selectedOrg?.id]);

  if (!auth.splashDone) {
    return <SplashScreen />;
  }

  if (!auth.isAuthenticated || auth.isRecovering) {
    return (
      <View style={styles.root}>
        {auth.mainScreen === 'login' ? (
          <LoginScreen
            email={auth.loginEmail}
            password={auth.loginPassword}
            rememberMe={auth.rememberMe}
            onEmailChange={auth.setLoginEmail}
            onPasswordChange={auth.setLoginPassword}
            onRememberChange={() =>
              auth.setRememberMe((current) => !current)
            }
            onSignIn={auth.handleSignIn}
            onForgotPassword={auth.openForgotPassword}
            onCreateAccount={() => auth.setMainScreen('signup')}
            loading={auth.isSigningIn}
          />
        ) : (
          <SignUpScreen
            fullName={auth.fullName}
            email={auth.signupEmail}
            password={auth.signupPassword}
            confirmPassword={auth.confirmPassword}
            onFullNameChange={auth.setFullName}
            onEmailChange={auth.setSignupEmail}
            onPasswordChange={auth.setSignupPassword}
            onConfirmPasswordChange={auth.setConfirmPassword}
            onCreateAccount={auth.handleCreateAccount}
            onSignIn={() => auth.setMainScreen('login')}
            loading={auth.isCreatingAccount}
          />
        )}

        <ForgotPasswordEmailScreen
          visible={auth.passwordSheet === 'email'}
          email={auth.resetEmail}
          onEmailChange={auth.setResetEmail}
          onClose={auth.closePasswordSheet}
          onSendCode={auth.handleSendResetCode}
          loading={auth.isSendingResetCode}
        />

        <ForgotPasswordScreen
          visible={auth.passwordSheet === 'verify'}
          email={auth.resetEmail}
          code={auth.verificationCode}
          onCodeChange={auth.setVerificationCode}
          onClose={auth.closePasswordSheet}
          onContinue={auth.handleVerifyCode}
          onResend={auth.handleResendCode}
          onChangeEmail={() => auth.setPasswordSheet('email')}
          resendSecondsLeft={auth.resendSecondsLeft}
          resending={auth.isResendingCode}
          loading={auth.isVerifyingCode}
        />

        <ResetPasswordScreen
          visible={auth.passwordSheet === 'reset'}
          email={auth.resetEmail}
          password={auth.newPassword}
          confirmPassword={auth.confirmNewPassword}
          onPasswordChange={auth.setNewPassword}
          onConfirmPasswordChange={auth.setConfirmNewPassword}
          onClose={auth.closePasswordSheet}
          onFinish={auth.handleFinishReset}
          loading={auth.isUpdatingPassword}
        />

        <PasswordResetSuccessScreen
          visible={auth.passwordSheet === 'success'}
          onClose={auth.closePasswordSheet}
          onReturnToLogin={auth.handleReturnToLogin}
        />

        <ToastHost />
        <ConfirmationHost />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {activeView === 'org-list' && (
        <OrganizationListScreen
          organizations={org.organizations}
          userName={auth.userName}
          isLoading={org.isLoadingOrganizations}
          loadError={org.organizationLoadError}
          onRetry={() => {
            void org.reloadOrganizations();
          }}
          showJoinedToast={org.showJoinedToast}
          onDismissToast={() => org.setShowJoinedToast(false)}
          onSelectOrganization={(selected) => {
            org.setSelectedOrg(selected);
            setIsInvitesModalVisible(false);
            setActiveView('dashboard');
          }}
          onOpenCreateOrg={() => setActiveView('create-org')}
          onOpenJoinOrg={() => org.setIsJoinModalVisible(true)}
          onOpenStatusModal={(item) => org.setStatusModalOrg(item)}
          onOpenProfile={() => {
            setProfileReturnView('org-list');
            setActiveView('profile');
          }}
        />
      )}

      {activeView === 'create-org' && (
        <CreateOrganizationScreen
          onBack={() => setActiveView('org-list')}
          onCreateSuccess={(formData) => {
            org.handleCreateOrganization(formData);
          }}
        />
      )}

      {activeView === 'dashboard' && selectedOrg && (
        <DashboardHomeScreen
          organizationId={selectedOrg.id}
          organizationName={selectedOrg.name}
          role={selectedOrg.role}
          onBackToOrgList={() => setActiveView('org-list')}
          onOpenCalendar={() => setActiveView('calendar')}
          onOpenBudgeting={() => setActiveView('budgeting')}
          onOpenAddExpense={() => setActiveView('budgeting-add-expense')}
          onOpenRundown={() => navigateTo('rundown-list')}
          onOpenNotes={() => navigateTo('notes-list')}
          onOpenNotifications={() => navigateTo('notifications')}
          onOpenInvites={() => setIsInvitesModalVisible(true)}
          onOpenDivisions={() => setActiveView('divisions')}
          onOpenTasks={() => setActiveView('organization-tasks')}
          onOpenAlbum={() => setActiveView('album')}
          onOpenProfile={() => {
            setProfileReturnView('dashboard');
            setActiveView('profile');
          }}
        />
      )}

      {activeView === 'album' && selectedOrg && (
        <AlbumScreen
          organizationId={selectedOrg.id}
          divisionId={selectedOrg.divisionId}
          role={selectedOrg.role}
          onBack={() => setActiveView('dashboard')}
        />
      )}

      {activeView === 'organization-tasks' && selectedOrg && (
        <DivisionTasksScreen
          organizationId={selectedOrg.id}
          divisionId={null}
          canCreateTask={isCoordinator || isExecutive}
          canDeleteTask={(task) =>
            isExecutive || (isCoordinator && task.division_id === selectedOrg.divisionId)
          }
          screenTitle="Tasks"
          onBack={() => setActiveView('dashboard')}
          onCreateTask={isCoordinator || isExecutive ? () => {
            if (isCoordinator && !selectedOrg.divisionId) {
              showMessage(
                'No division assigned',
                'Ask an executive to assign you to a division first.',
              );
              return;
            }

            setSelectedTask(null);
            setActiveView('coordinator-task-edit');
          } : undefined}
          onOpenTask={(task) => {
            setSelectedTask(task);

            setActiveView(
              isExecutive || (isCoordinator && task.division_id === selectedOrg.divisionId)
                ? 'coordinator-task-edit'
                : 'member-task-details',
            );
          }}
        />
      )}

      {activeView === 'coordinator-task-edit' && selectedOrg && (isExecutive || (isCoordinator && selectedOrg.divisionId)) && (
        <TaskDetailsScreen
          organizationId={selectedOrg.id}
          divisionId={isExecutive ? selectedTask?.division_id ?? null : selectedOrg.divisionId ?? null}
          task={selectedTask}
          canChooseDivision={isExecutive}
          readOnly={Boolean(isCoordinator && selectedTask && selectedTask.division_id !== selectedOrg.divisionId)}
          onBack={() => setActiveView('organization-tasks')}
          onSaved={() => setActiveView('organization-tasks')}
        />
      )}

      {activeView === 'member-task-details' && selectedOrg && selectedTask && (
        <TaskDetailsScreen
          organizationId={selectedOrg.id}
          divisionId={selectedTask.division_id}
          task={selectedTask}
          memberMode
          onBack={() => setActiveView('organization-tasks')}
          onSaved={() => setActiveView('organization-tasks')}
        />
      )}

      {activeView === 'divisions' && selectedOrg && (
        <DivisionManagementScreen
          organizationName={selectedOrg.name}
          divisions={divisions}
          members={divisionMembers}
          readOnly={!isExecutive}
          onBack={() => setActiveView('dashboard')}
          onSwitchTab={(tab) => {
            if (tab === 'home') setActiveView('dashboard');
            else if (tab === 'calendar') setActiveView('calendar');
            else if (tab === 'profile') {
              setProfileReturnView('divisions');
              setActiveView('profile');
            }
          }}
          onAssignMember={async (memberId, divisionId) => {
            const { data, error } = await supabase
              .from('organization_members')
              .update({ division_id: divisionId })
              .eq('id', memberId)
              .eq('organization_id', selectedOrg.id)
              .select('id')
              .maybeSingle();

            if (error) {
              showToast('error', 'Could not update division', error.message);
              return;
            }

            if (!data) {
              showToast(
                'error',
                'Could not update division',
                'You may not have permission to change this member.',
              );
              return;
            }

            showToast(
              'success',
              'Division updated',
              'The member was reassigned successfully.',
            );

            setDivisionMembers((current) =>
              current.map((member) =>
                member.id === memberId
                  ? { ...member, divisionId }
                  : member,
              ),
            );
          }}
          onRemoveMember={async (memberId) => {
            if (!isExecutive) {
              showToast(
                'error',
                'Permission denied',
                'Only an Executive can remove a member.',
              );
              return false;
            }

            const { data, error } = await supabase
              .from('organization_members')
              .update({
                status: 'inactive',
                division_id: null,
              })
              .eq('id', memberId)
              .eq('organization_id', selectedOrg.id)
              .eq('status', 'active')
              .select('id')
              .maybeSingle();

            if (error) {
              showToast(
                'error',
                'Could not remove member',
                error.message,
              );
              return false;
            }

            if (!data) {
              showToast(
                'error',
                'Could not remove member',
                'The member could not be found or you do not have permission.',
              );
              return false;
            }

            setDivisionMembers((current) =>
              current.filter((member) => member.id !== memberId),
            );

            showToast(
              'success',
              'Member removed',
              'The member no longer has access to this organization.',
            );

            return true;
          }}
          onAddDivision={async (name) => {
            const divisionName = name.trim();

            if (!divisionName) return false;

            const { data, error } = await supabase
              .from('divisions')
              .insert({
                organization_id: selectedOrg.id,
                name: divisionName,
              })
              .select('id, name')
              .single();

            if (error || !data) {
              showToast(
                'error',
                'Could not add division',
                error?.code === '23505'
                  ? 'A division with this name already exists.'
                  : error?.message ?? 'Could not save the new division.',
              );

              return false;
            }

            const divisionPalette = [colors.primary, colors.primaryDark];

            setDivisions((current) => {
              const index = current.length;

              return [
                ...current,
                {
                  id: data.id,
                  name: data.name,
                  color: divisionPalette[index % divisionPalette.length],
                  backgroundColor: index % 2 === 0
                    ? colors.primarySoft
                    : colors.secondarySoft,
                },
              ];
            });

            showToast(
              'success',
              'Division added',
              `${data.name} has been added successfully.`,
            );

            return true;
          }}
          onDeleteDivision={async (divisionId) => {
            if (!isExecutive) {
              showToast(
                'error',
                'Permission denied',
                'Only an Executive can delete a division.',
              );
              return false;
            }

            const { error } = await supabase.rpc('delete_division', {
              p_organization_id: selectedOrg.id,
              p_division_id: divisionId,
            });

            if (error) {
              showToast(
                'error',
                'Could not delete division',
                error.message,
              );
              return false;
            }

            setDivisions((current) =>
              current.filter((division) => division.id !== divisionId),
            );

            setDivisionMembers((current) =>
              current.map((member) =>
                member.divisionId === divisionId
                  ? { ...member, divisionId: null }
                  : member,
              ),
            );

            showToast(
              'success',
              'Division deleted',
              'Members are now unassigned and existing events were kept.',
            );

            return true;
          }}
        />
      )}

      {activeView === 'calendar' && selectedOrg && (
        <CalendarScreen
          organizationId={selectedOrg.id}
          organizationName={selectedOrg.name}
          role={isCoordinator ? 'Coordinator' : isMember ? 'Member' : 'Executive'}
          divisionId={selectedOrg.divisionId}
          onSwitchTab={(tab) => {
            if (tab === 'home') setActiveView('dashboard');
            else if (tab === 'divisions') setActiveView('divisions');
            else if (tab === 'profile') {
              setProfileReturnView('calendar');
              setActiveView('profile');
            }
          }}
          onOpenRundown={(event) => {
            if (!event.linkedRundown) return;
            setSelectedRundown({
              id: event.linkedRundown.id,
              title: event.linkedRundown.title,
              eventDate: event.dateLabel,
              updatedLabel: '',
              itemCount: 0,
            });
            setRundownReturnView('calendar');
            setActiveView('rundown-details');
          }}
          eventDraft={eventDraft}
          editingDraftEvent={editingCalendarEvent}
          onChooseRundown={(draft, editingEvent) => {
            setEventDraft(draft);
            setEditingCalendarEvent(editingEvent);
            setActiveView('rundown-select');
          }}
          onRundownChange={async (eventId, rundown) => {
            if (rundown.previousRundownId && rundown.previousRundownId !== rundown.rundownId) {
              const cleared = await linkRundownToEvent(
                selectedOrg.id,
                rundown.previousRundownId,
                null,
              );
              if (!cleared) return false;
            }
            if (rundown.rundownId && rundown.rundownId !== rundown.previousRundownId) {
              return linkRundownToEvent(selectedOrg.id, rundown.rundownId, eventId);
            }
            return true;
          }}
          onDiscardDraft={() => {
            setEventDraft(null);
            setEditingCalendarEvent(null);
          }}
        />
      )}

      {(activeView === 'budgeting' || activeView === 'budgeting-add-expense') && selectedOrg && (
        <BudgetingScreen
          organizationId={selectedOrg.id}
          onBack={() => setActiveView('dashboard')}
          openAddExpense={activeView === 'budgeting-add-expense'}
          canAddRevenue={isExecutive}
          canAddExpense={isExecutive || isCoordinator}
          canReviewTransactions={isExecutive}
        />
      )}

      {activeView === 'rundown-list' && selectedOrg && (
        <RundownListScreen
          organizationId={selectedOrg?.id ?? ''}
          organizationName={selectedOrg?.name ?? ''}
          canCreate={!isMember}
          canAttach={isExecutive}
          onBack={() => setActiveView('dashboard')}
          onOpenRundown={(rundown) => {
            setSelectedRundown(rundown);
            setRundownReturnView('rundown-list');
            navigateTo('rundown-details');
          }}
          onCreateRundown={() => {
            setSelectedRundown(null);
            navigateTo('rundown-edit');
          }}
        />
      )}

      {activeView === 'rundown-details' && selectedOrg && selectedRundown && (
        <RundownDetailsScreen
          organizationId={selectedOrg.id}
          rundown={selectedRundown}
          canEdit={isExecutive}
          onBack={() => setActiveView(rundownReturnView)}
          onEdit={() => navigateTo('rundown-edit')}
        />
      )}

      {activeView === 'rundown-edit' && selectedOrg && (isExecutive || (isCoordinator && !selectedRundown)) && (
        <EditRundownScreen
          organizationId={selectedOrg.id}
          rundown={selectedRundown}
          onBack={() => setActiveView(selectedRundown ? 'rundown-details' : 'rundown-list')}
          onSave={(rundown) => {
            setSelectedRundown(rundown);
            setActiveView('rundown-details');
          }}
        />
      )}

      {activeView === 'rundown-select' && selectedOrg && isExecutive && eventDraft && (
        <SelectRundownScreen
          organizationId={selectedOrg.id}
          eventTitle={eventDraft.title.trim() || 'New event'}
          onBack={() => setActiveView('calendar')}
          onAttach={(selected) => {
            const rundown = selected[0];
            if (!rundown) return;
            setEventDraft((current) => current
              ? { ...current, rundownId: rundown.id, rundownTitle: rundown.title }
              : current);
            setActiveView('calendar');
          }}
        />
      )}

      {activeView === 'notes-list' && (
        <NotesListScreen
          organizationId={selectedOrg?.id ?? ''}
          organizationName={selectedOrg?.name ?? ''}
          role={noteRole}
          divisionId={selectedOrg?.divisionId}
          onBack={() => setActiveView('dashboard')}
          onCreateNote={() => {
            if (isMember) {
              setEditingNote(null);
              navigateTo('notes-new');
              return;
            }
            setShowNoteTypeModal(true);
          }}
          onOpenEditNote={(note) => {
            setEditingNote(note);
            navigateTo('notes-new');
          }}
        />
      )}

      {activeView === 'notes-voice' && selectedOrg && !isMember && (
        <VoiceNoteScreen
          organizationId={selectedOrg.id}
          role={noteRole}
          divisionId={selectedOrg.divisionId}
          divisionName={assignedDivisionName}
          organizationName={selectedOrg.name}
          onBack={() => setActiveView('notes-list')}
          onNoteGenerated={(summary, transcript) => {
            setVoiceNoteSummary(summary);
            setVoiceNoteTranscript(transcript);
            setActiveView('notes-voice-review');
          }}
        />
      )}

      {activeView === 'notes-voice-review' && selectedOrg && voiceNoteSummary && !isMember && (
        <VoiceNoteReviewScreen
          organizationId={selectedOrg.id}
          role={noteRole}
          divisionId={selectedOrg.divisionId}
          divisionName={assignedDivisionName}
          organizationName={selectedOrg.name}
          summary={voiceNoteSummary}
          transcript={voiceNoteTranscript}
          onBack={() => {
            setVoiceNoteSummary(null);
            setVoiceNoteTranscript('');
            setActiveView('notes-list');
          }}
          onSaved={() => {
            setVoiceNoteSummary(null);
            setVoiceNoteTranscript('');
            setActiveView('notes-list');
          }}
        />
      )}

      {activeView === 'notes-new' && (
        <NewNoteScreen
          organizationId={selectedOrg?.id ?? ''}
          organizationName={selectedOrg?.name ?? ''}
          role={noteRole}
          divisionId={selectedOrg?.divisionId}
          divisionName={assignedDivisionName}
          note={editingNote}
          onBack={() => {
            setEditingNote(null);
            setActiveView('notes-list');
          }}
          onSaveSuccess={() => {
            setEditingNote(null);
            setActiveView('notes-list');
          }}
        />
      )}

      {activeView === 'notifications' && selectedOrg && (
        <NotificationScreen
          organizationId={selectedOrg.id}
          onBack={() => setActiveView('dashboard')}
        />
      )}

      {activeView === 'profile' && (
        <View style={styles.root}>
          <ProfileScreen
            userName={auth.userName || 'User'}
            userEmail={auth.userEmail || auth.loginEmail}
            onBack={() => setActiveView(profileReturnView)}
            showBackButton={profileReturnView === 'org-list'}
            onSaveName={async (name) => {
              const { data: { user }, error: userError } = await supabase.auth.getUser();

              if (userError || !user) {
                showToast(
                  'error',
                  'Could not update profile',
                  userError?.message ?? 'Sign in again and retry.',
                );
                return false;
              }

              const { data, error } = await supabase
                .from('profiles')
                .update({ full_name: name })
                .eq('id', user.id)
                .select('id')
                .maybeSingle();

              if (error || !data) {
                showToast(
                  'error',
                  'Could not update profile',
                  error?.message ?? 'Your profile could not be found.',
                );
                return false;
              }

              const { error: metadataError } = await supabase.auth.updateUser({
                data: { full_name: name },
              });

              if (metadataError) {
                const { error: rollbackError } = await supabase
                  .from('profiles')
                  .update({ full_name: auth.userName })
                  .eq('id', user.id);

                showToast(
                  'error',
                  'Profile update incomplete',
                  rollbackError
                    ? `${metadataError.message} The profile row could not be restored: ${rollbackError.message}`
                    : metadataError.message,
                );

                return false;
              }

              return true;
            }}
            onSignOut={() => {
              void auth.handleSignOut().then((signedOut) => {
                if (signedOut) setActiveView('org-list');
              });
            }}
          />
          {profileReturnView !== 'org-list' ? (
            <OrganizationBottomTabBar
              activeTab="profile"
              onSelect={(tab: OrganizationTab) => {
                if (tab === 'home') setActiveView('dashboard');
                else if (tab === 'calendar') setActiveView('calendar');
                else if (tab === 'divisions') setActiveView('divisions');
              }}
            />
          ) : null}
        </View>
      )}

      {isCoordinator
        && !selectedOrg?.divisionId
        && activeView === 'coordinator-task-edit'
        && (
          <View style={styles.missingDivision}>
            <Text style={styles.missingDivisionTitle}>No division assigned</Text>
            <Text style={styles.missingDivisionText}>
              Ask an executive to assign you to a division before managing members and tasks.
            </Text>
          </View>
        )}

      <OrganizationStatusModal
        visible={!!org.statusModalOrg}
        organization={org.statusModalOrg}
        onClose={() => org.setStatusModalOrg(null)}
        onSaveStatus={org.handleSaveStatus}
      />

      <JoinOrganizationModal
        visible={org.isJoinModalVisible}
        onClose={() => org.setIsJoinModalVisible(false)}
        onPreview={org.handlePreviewOrganizationInvite}
        onJoin={org.handleJoinOrganization}
      />

      <OrganizationCreatedModal
        visible={org.isCreatedModalVisible}
        orgName={org.createdOrgName}
        onEnterOrganization={() => {
          org.setIsCreatedModalVisible(false);
          setActiveView('dashboard');
        }}
      />

      <InvitesModal
        visible={isInvitesModalVisible && isExecutive}
        organizationId={selectedOrg?.id ?? ''}
        onClose={() => setIsInvitesModalVisible(false)}
      />

      <NoteTypeModal
        visible={showNoteTypeModal && !isMember}
        onClose={() => setShowNoteTypeModal(false)}
        onSelectManual={() => {
          setShowNoteTypeModal(false);
          setEditingNote(null);
          navigateTo('notes-new');
        }}
        onSelectVoice={() => {
          setShowNoteTypeModal(false);
          setVoiceNoteSummary(null);
          setVoiceNoteTranscript('');
          navigateTo('notes-voice');
        }}
      />

      <ToastHost />
      <ConfirmationHost />
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  missingDivision: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    backgroundColor: colors.background,
  },
  missingDivisionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  missingDivisionText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
  },
});
