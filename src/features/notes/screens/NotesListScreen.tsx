import React, { useCallback, useEffect, useState } from 'react';
import { useMemo } from 'react';
import {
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
import { confirmAction, showMessage, showToast } from '../../auth/utils/feedback';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { AppSearchBar } from '../../../components/AppSearchBar';
import { FilterPills } from '../../../components/FilterPills';
import { NoteAudience, NoteItem } from '../types';
import { supabase } from '../../../lib/supabase';

interface NotesListScreenProps {
  organizationId: string;
  organizationName: string;
  role?: 'executive' | 'coordinator' | 'member';
  divisionId?: string | null;
  onBack: () => void;
  onCreateNote: () => void;
  onOpenEditNote: (note: NoteItem) => void;
}

const filterTabs: NoteAudience[] = [
  'All',
  'Private',
  'Division',
  'Executive',
  'Coordinators',
  'Members',
];
const coordinatorFilterTabs: NoteAudience[] = ['Organization', 'My Division', 'Personal'];
const memberFilterTabs: NoteAudience[] = ['All', 'Personal', 'Organization'];

export function NotesListScreen({
  organizationId,
  organizationName,
  role = 'executive',
  divisionId = null,
  onBack,
  onCreateNote,
  onOpenEditNote,
}: NotesListScreenProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const roleBadges = useMemo(() => ({
    executive: { label: 'Executive', type: 'executive' as const, bgColor: colors.primarySoft, textColor: colors.primary },
    coordinator: { label: 'Coordinators', type: 'coordinators' as const, bgColor: colors.secondarySoft, textColor: colors.secondary },
    member: { label: 'Members', type: 'members' as const, bgColor: colors.successSoft, textColor: colors.success },
  }), [colors]);
  const [activeFilter, setActiveFilter] = useState<NoteAudience>(
    role === 'executive' ? 'All' : role === 'member' ? 'Personal' : 'Organization',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const loadNotes = useCallback(async () => {
    setIsLoading(true);
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      showMessage('Could not load notes', userError?.message ?? 'Sign in again and retry.');
      setIsLoading(false);
      return;
    }
    setCurrentUserId(user.id);
    const { data: noteRows, error } = await supabase
      .from('notes')
      .select('id, author_id, title, content, share_with_all_members, is_member_private, created_at')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) {
      showMessage('Could not load notes', error.message);
      setIsLoading(false);
      return;
    }

    const noteIds = (noteRows ?? []).map((note) => note.id);
    const [roleResult, divisionResult] = noteIds.length
      ? await Promise.all([
          supabase.from('note_audience_roles').select('note_id, role').in('note_id', noteIds),
          supabase.from('note_audience_divisions').select('note_id, division_id').in('note_id', noteIds),
        ])
      : [{ data: [], error: null }, { data: [], error: null }];

    if (roleResult.error || divisionResult.error) {
      showMessage('Could not load note audiences', roleResult.error?.message ?? divisionResult.error?.message ?? 'Could not load note audiences.');
      setIsLoading(false);
      return;
    }

    const divisionIds = [...new Set((divisionResult.data ?? []).map((row) => row.division_id))];
    const { data: divisionRows, error: divisionsError } = divisionIds.length
      ? await supabase.from('divisions').select('id, name').in('id', divisionIds)
      : { data: [], error: null };
    if (divisionsError) {
      showMessage('Could not load note divisions', divisionsError.message);
      setIsLoading(false);
      return;
    }

    const divisionNames = new Map((divisionRows ?? []).map((division) => [division.id, division.name]));
    setNotes((noteRows ?? []).map((note) => {
      const roles = (roleResult.data ?? []).filter((row) => row.note_id === note.id);
      const noteDivisions = (divisionResult.data ?? []).filter((row) => row.note_id === note.id);
      const roleAudiences = roles.map((row) => row.role);
      const hasOrganizationAudience = note.share_with_all_members || roleAudiences.length > 0;
      const scopeLabel: NoteItem['scopeLabel'] = hasOrganizationAudience
        ? 'Organization'
        : noteDivisions.length
          ? 'Division'
          : 'Personal';
      const badges: NoteItem['badges'] = [
        ...roles.flatMap((row) => row.role in roleBadges ? [roleBadges[row.role as keyof typeof roleBadges]] : []),
        ...noteDivisions.flatMap((row) => {
          const name = divisionNames.get(row.division_id);
          return name ? [{
            label: name,
            type: 'division' as const,
            bgColor: colors.primarySoft,
            textColor: colors.primary,
          }] : [];
        }),
        ...(note.share_with_all_members ? [{
          label: 'All Members',
          type: 'members' as const,
          bgColor: colors.secondarySoft,
          textColor: colors.primary,
        }] : []),
      ];
      const audienceCategory: NoteAudience[] = ['All'];
      if (hasOrganizationAudience) audienceCategory.push('Organization');
      if (note.share_with_all_members) audienceCategory.push('Members');
      if (roles.some((row) => row.role === 'executive')) audienceCategory.push('Executive');
      if (roles.some((row) => row.role === 'coordinator')) audienceCategory.push('Coordinators');
      if (noteDivisions.length) audienceCategory.push('Division');
      if (divisionId && noteDivisions.some((row) => row.division_id === divisionId)) {
        audienceCategory.push('My Division');
      }
      if (!badges.length) {
        audienceCategory.push('Private', 'Personal');
        badges.push({ label: 'Private', type: 'private', bgColor: colors.primarySoft, textColor: colors.text });
      }

      return {
        id: note.id,
        authorId: note.author_id,
        isMemberPrivate: note.is_member_private,
        title: note.title,
        content: note.content,
        dateLabel: new Date(note.created_at).toLocaleString(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
        badges,
        audienceCategory,
        divisionIds: noteDivisions.map((row) => row.division_id),
        roleAudiences,
        shareWithAllMembers: note.share_with_all_members,
        scopeLabel,
      };
    }));
    setIsLoading(false);
  }, [divisionId, organizationId, roleBadges]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const filteredNotes = notes.filter((note) => {
    const matchesFilter =
      activeFilter === 'All' ? true : note.audienceCategory.includes(activeFilter);
    const matchesSearch =
      note.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      note.content.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesMemberScope = role !== 'member' || activeFilter === 'All' || (
      activeFilter === 'Personal'
        ? note.scopeLabel === 'Personal' && note.authorId === currentUserId
        : note.shareWithAllMembers
    );
    return matchesFilter && matchesSearch && matchesMemberScope;
  });
  const visibleNoteCount = filteredNotes.length;
  const visibleTabs = role === 'executive'
    ? filterTabs
    : role === 'member'
      ? memberFilterTabs
      : coordinatorFilterTabs;

  const deleteNote = async (noteId: string) => {
    const { data, error } = await supabase
      .from('notes')
      .delete()
      .eq('id', noteId)
      .eq('organization_id', organizationId)
      .select('id')
      .maybeSingle();
    if (error || !data) {
      showToast('error', 'Could not delete note', error?.message ?? 'You may not have permission to delete this note.');
      return;
    }
    setNotes((current) => current.filter((note) => note.id !== noteId));
    showToast('success', 'Note deleted', 'The note was deleted successfully.');
  };

  const canDeleteNote = (note: NoteItem) => (
    note.isMemberPrivate || note.scopeLabel === 'Personal'
      ? note.authorId === currentUserId
      : role !== 'member' && (role === 'executive'
        || (
          note.scopeLabel === 'Division'
          && !!divisionId
          && note.divisionIds.length > 0
          && note.divisionIds.every((id) => id === divisionId)
          && (role === 'coordinator' || note.authorId === currentUserId)
        )
      )
  );

  const confirmDeleteNote = (note: NoteItem) => {
    confirmAction(
      'Delete note?',
      `Are you sure you want to delete "${note.title}"? This cannot be undone.`,
      () => { void deleteNote(note.id); },
      'Delete',
    );
  };

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Notes"
        subtitle={`${organizationName} · ${visibleNoteCount} ${visibleNoteCount === 1 ? 'note' : 'notes'}`}
        onBack={onBack}
        rightSlot={(
          <TouchableOpacity
            style={styles.searchBtn}
            onPress={() => setIsSearching((prev) => !prev)}
            hitSlop={8}
            accessibilityLabel="Toggle search"
          >
            <Svg width={18} height={18} viewBox="0 0 24 24">
              <Circle cx="11" cy="11" r="7" stroke={colors.text} strokeWidth={1.9} fill="none" />
              <Path d="M16.5 16.5L21 21" stroke={colors.text} strokeWidth={1.9} strokeLinecap="round" />
            </Svg>
          </TouchableOpacity>
        )}
      />

      {/* Inline Search Bar */}
      {isSearching && (
        <View style={styles.searchWrap}>
          <AppSearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search notes..."
          />
        </View>
      )}

      {/* Horizontal Pill Filters */}
      <View style={styles.tabsContainer}>
        <FilterPills
          selected={activeFilter}
          onSelect={setActiveFilter}
          items={visibleTabs.map((tab) => ({ id: tab, label: tab }))}
        />
      </View>

      {/* Notes List */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.notesList}>
          {!isLoading && visibleNoteCount === 0 && (
            <View style={styles.noteCard}>
              <Text style={styles.noteTitle}>No notes found</Text>
              <Text style={styles.noteBody}>
                {searchQuery || activeFilter !== 'All'
                  ? 'Try another search or audience filter.'
                  : 'Create a note to start sharing information with your organization.'}
              </Text>
            </View>
          )}
          {filteredNotes.map((note) => (
            <View key={note.id} style={styles.noteCard}>
              <View style={styles.noteTopRow}>
                <Text style={styles.noteTitle}>{note.title}</Text>
                <View style={styles.noteActions}>
                  {canDeleteNote(note) && (
                    <>
                      <TouchableOpacity
                        onPress={() => onOpenEditNote(note)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${note.title}`}
                      >
                        <Text style={styles.editNoteAction}>Edit</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => confirmDeleteNote(note)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${note.title}`}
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
                    </>
                  )}
                </View>
              </View>

              {role !== 'executive' && <Text style={styles.scopeLabel}>{note.scopeLabel}</Text>}
              <Text style={styles.noteBody}>{note.content}</Text>

              {/* Bottom Meta & Badges */}
              <View style={styles.noteBottomRow}>
                <View style={styles.dateMeta}>
                  <Svg width={12} height={12} viewBox="0 0 24 24" style={styles.calIcon}>
                    <Rect x="3" y="4" width="18" height="18" rx="3" stroke={colors.muted} strokeWidth={1.8} fill="none" />
                    <Path d="M16 2V6M8 2V6M3 10H21" stroke={colors.muted} strokeWidth={1.8} strokeLinecap="round" />
                  </Svg>
                  <Text style={styles.dateText}>{note.dateLabel}</Text>
                </View>

                <View style={styles.badgesWrap}>
                  {note.badges.map((b, idx) => (
                    <View key={idx} style={[styles.badgePill, { backgroundColor: b.bgColor }]}>
                      {b.type === 'executive' && (
                        <Svg width={10} height={10} viewBox="0 0 20 20" style={styles.badgeIcon}>
                          <Path d="M10 2L3 5V10C3 14.5 6 18 10 19C14 18 17 14.5 17 10V5L10 2Z" fill="none" stroke={b.textColor} strokeWidth={1.8} />
                          <Path d="M7 10L9 12L13 8" stroke={b.textColor} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                        </Svg>
                      )}
                      {b.type === 'coordinators' && (
                        <Svg width={10} height={10} viewBox="0 0 20 20" style={styles.badgeIcon}>
                          <Circle cx="8" cy="6" r="3" fill="none" stroke={b.textColor} strokeWidth={1.8} />
                          <Path d="M3 16 C3 13, 5 11, 8 11 C11 11, 13 13, 13 16" fill="none" stroke={b.textColor} strokeWidth={1.8} />
                          <Circle cx="15" cy="7" r="2.2" fill="none" stroke={b.textColor} strokeWidth={1.4} />
                        </Svg>
                      )}
                      {b.type === 'members' && (
                        <Svg width={10} height={10} viewBox="0 0 20 20" style={styles.badgeIcon}>
                          <Circle cx="10" cy="7" r="3.5" fill="none" stroke={b.textColor} strokeWidth={1.8} />
                          <Path d="M4 17 C4 13.5, 6.5 12, 10 12 C13.5 12, 16 13.5, 16 17" fill="none" stroke={b.textColor} strokeWidth={1.8} />
                        </Svg>
                      )}
                      {b.type === 'private' && (
                        <Svg width={10} height={10} viewBox="0 0 20 20" style={styles.badgeIcon}>
                          <Path d="M5 8V6A5 5 0 0 1 15 6V8" stroke={b.textColor} strokeWidth={1.8} fill="none" />
                          <Rect x="4" y="8" width="12" height="9" rx="2" stroke={b.textColor} strokeWidth={1.8} fill="none" />
                        </Svg>
                      )}
                      {b.type === 'division' && (
                        <Svg width={10} height={10} viewBox="0 0 20 20" style={styles.badgeIcon}>
                          <Path d="M4 3H16V17L10 13L4 17V3Z" stroke={b.textColor} strokeWidth={1.8} fill="none" />
                        </Svg>
                      )}
                      <Text style={[styles.badgeText, { color: b.textColor }]}>{b.label}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      <TouchableOpacity
        style={styles.fab}
        onPress={onCreateNote}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Create note"
      >
        <Svg width={22} height={22} viewBox="0 0 24 24">
          <Path d="M12 5V19M5 12H19" stroke={colors.surface} strokeWidth={2.4} strokeLinecap="round" />
        </Svg>
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  searchBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    paddingHorizontal: 20,
    marginBottom: 8,
  },
  tabsContainer: {
    marginBottom: 12,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 96,
  },
  notesList: {
    gap: 12,
  },
  noteCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  noteTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  noteActions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: 10 },
  editNoteAction: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  scopeLabel: { color: colors.primary, fontSize: 10, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 },
  noteTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.2,
    flex: 1,
  },
  noteBody: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 20,
    marginBottom: 14,
  },
  noteBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  dateMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  calIcon: {
    marginRight: 5,
  },
  dateText: {
    fontSize: 12,
    color: colors.muted,
  },
  badgesWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 6,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  badgeIcon: {
    marginRight: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});
