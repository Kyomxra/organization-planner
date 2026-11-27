import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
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
import { supabase } from '../../../lib/supabase';
import { AudienceSelection, NoteAudienceModal } from '../components/NoteAudienceModal';
import type { VoiceNoteSummary } from '../services/aiVoiceNoteService';

interface VoiceNoteReviewScreenProps {
  organizationId: string;
  organizationName: string;
  role?: 'executive' | 'coordinator' | 'member';
  divisionId?: string | null;
  divisionName?: string;
  summary: VoiceNoteSummary;
  transcript: string;
  onBack: () => void;
  onSaved: () => void;
}

function toBulletText(items: string[]): string {
  return items.map((item) => `- ${item}`).join('\n');
}

function bulletItems(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.replace(/^\s*[-•]\s*/, '').trim())
    .filter(Boolean);
}

function sectionBlock(heading: string, body: string): string | null {
  const trimmed = body.trim();
  if (!trimmed) return null;
  return `${heading}\n${trimmed}`;
}

function bulletBlock(heading: string, raw: string): string | null {
  const items = bulletItems(raw);
  if (!items.length) return null;
  return `${heading}\n${items.map((item) => `- ${item}`).join('\n')}`;
}

export function VoiceNoteReviewScreen({
  organizationId,
  organizationName,
  role = 'executive',
  divisionId = null,
  divisionName,
  summary,
  transcript,
  onBack,
  onSaved,
}: VoiceNoteReviewScreenProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [title, setTitle] = useState(summary.title);
  const [summaryText, setSummaryText] = useState(summary.summary);
  const [pointsText, setPointsText] = useState(toBulletText(summary.importantPoints));
  const [decisionsText, setDecisionsText] = useState(toBulletText(summary.decisions));
  const [actionsText, setActionsText] = useState(toBulletText(summary.actionItems));
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [audienceText, setAudienceText] = useState('Only Me');
  const [isAudienceModalOpen, setIsAudienceModalOpen] = useState(false);
  const [audienceSelection, setAudienceSelection] = useState<AudienceSelection>({
    isOnlyMe: true,
    isDivision: false,
    selectedDivisions: [],
    isExecutive: false,
    isCoordinators: false,
    isAllMembers: false,
  });
  const [divisions, setDivisions] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (role !== 'executive') {
      setDivisions(divisionId && divisionName ? [{ id: divisionId, name: divisionName }] : []);
      return;
    }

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
    return () => {
      active = false;
    };
  }, [divisionId, divisionName, organizationId, role]);

  const handleSaveAudience = (newSelection: AudienceSelection) => {
    setAudienceSelection(newSelection);
    if (newSelection.isOnlyMe) {
      setAudienceText('Only Me');
      return;
    }

    const parts: string[] = [];
    if (newSelection.isDivision) {
      parts.push(role === 'executive' ? 'Division' : `My Division${divisionName ? ` · ${divisionName}` : ''}`);
    }
    if (newSelection.isExecutive) parts.push('Executive');
    if (newSelection.isCoordinators) parts.push('Coordinators');
    if (newSelection.isAllMembers) parts.push('All Members');
    setAudienceText(parts.join(', ') || 'Only Me');
  };

  const handleSave = async () => {
    if (isSaving) return;
    if (!title.trim()) {
      showMessage('Title Required', 'Please enter a title for your note.');
      return;
    }
    if (audienceSelection.isDivision && audienceSelection.selectedDivisions.length === 0) {
      showMessage(
        'Choose a division',
        'Select at least one division or turn off division sharing.',
      );
      return;
    }

    const content = [
      sectionBlock('Summary', summaryText),
      bulletBlock('Important Points', pointsText),
      bulletBlock('Decisions', decisionsText),
      bulletBlock('Action Items', actionsText),
      sectionBlock('Original Transcript', transcript),
    ].filter((block): block is string => Boolean(block)).join('\n\n');

    setIsSaving(true);
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setIsSaving(false);
      showToast(
        'error',
        'Could not save note',
        userError?.message ?? 'Sign in again and retry.',
      );
      return;
    }

    const { data: createdNote, error } = await supabase
      .from('notes')
      .insert({
        organization_id: organizationId,
        author_id: user.id,
        title: title.trim(),
        content: content.trim(),
        share_with_all_members: role === 'executive' && audienceSelection.isAllMembers,
      })
      .select('id')
      .single();

    if (error || !createdNote) {
      setIsSaving(false);
      showToast('error', 'Could not save note', error?.message ?? 'The note could not be created.');
      return;
    }

    const roles = [
      ...(role === 'executive' && audienceSelection.isExecutive ? ['executive'] : []),
      ...(role === 'executive' && audienceSelection.isCoordinators ? ['coordinator'] : []),
    ];

    const audienceWrites = await Promise.all([
      roles.length
        ? supabase.from('note_audience_roles').insert(
            roles.map((audienceRole) => ({
              organization_id: organizationId,
              note_id: createdNote.id,
              role: audienceRole,
            })),
          )
        : Promise.resolve({ error: null }),
      audienceSelection.selectedDivisions.length
        ? supabase.from('note_audience_divisions').insert(
            audienceSelection.selectedDivisions.map((selectedDivisionId) => ({
              organization_id: organizationId,
              note_id: createdNote.id,
              division_id: selectedDivisionId,
            })),
          )
        : Promise.resolve({ error: null }),
    ]);

    const audienceError = audienceWrites.find((result) => result.error)?.error;
    if (audienceError) {
      const { error: rollbackError } = await supabase
        .from('notes')
        .delete()
        .eq('id', createdNote.id);

      setIsSaving(false);
      showToast(
        'error',
        'Could not save note audience',
        rollbackError
          ? `${audienceError.message} The note was created but could not be removed; review it in Notes. ${rollbackError.message}`
          : audienceError.message,
      );
      return;
    }

    showToast(
      'success',
      'Note Saved',
      `Your note "${title.trim()}" is visible to ${audienceText}.`,
    );
    setIsSaving(false);
    onSaved();
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.root}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} hitSlop={10} disabled={isSaving}>
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <Path
              d="M15 18L9 12L15 6"
              fill="none"
              stroke={colors.text}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>AI Voice Note</Text>
        <TouchableOpacity
          style={[styles.savePill, isSaving && styles.savePillDisabled]}
          onPress={() => { void handleSave(); }}
          activeOpacity={0.8}
          disabled={isSaving}
        >
          <Text style={styles.savePillText}>{isSaving ? 'Saving' : 'Save'}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Field label="Title" value={title} onChangeText={setTitle} placeholder="Add a note title" />
        <Field
          label="Summary"
          value={summaryText}
          onChangeText={setSummaryText}
          placeholder="Summary"
          multiline
        />
        <Field
          label="Important Points"
          value={pointsText}
          onChangeText={setPointsText}
          placeholder="- Add a point"
          multiline
        />
        <Field
          label="Decisions"
          value={decisionsText}
          onChangeText={setDecisionsText}
          placeholder="- Add a decision"
          multiline
        />
        <Field
          label="Action Items"
          value={actionsText}
          onChangeText={setActionsText}
          placeholder="- Add an action"
          multiline
        />

        <View style={styles.transcriptCard}>
          <TouchableOpacity
            style={styles.transcriptHeader}
            onPress={() => setTranscriptOpen((open) => !open)}
            activeOpacity={0.8}
          >
            <Text style={styles.fieldLabel}>Original Transcript</Text>
            <Text style={styles.transcriptToggle}>{transcriptOpen ? 'Hide' : 'Show'}</Text>
          </TouchableOpacity>
          {transcriptOpen ? (
            <ScrollView style={styles.transcriptScroll} nestedScrollEnabled>
              <Text style={styles.transcriptBody}>{transcript.trim() || 'No transcript was returned.'}</Text>
            </ScrollView>
          ) : null}
        </View>

        <TouchableOpacity
          style={styles.visibleCard}
          onPress={() => setIsAudienceModalOpen(true)}
          activeOpacity={0.85}
        >
          <View style={styles.eyeIconBox}>
            <Svg width={18} height={18} viewBox="0 0 24 24">
              <Path
                d="M1 12S5 5 12 5S23 12 23 12S19 19 12 19S1 12 1 12Z"
                stroke={colors.primary}
                strokeWidth={2}
                fill="none"
              />
              <Circle cx="12" cy="12" r="3" stroke={colors.primary} strokeWidth={2} fill="none" />
            </Svg>
          </View>
          <View style={styles.visibleInfo}>
            <Text style={styles.visibleTitle}>Visible to</Text>
            <Text style={styles.visibleSub}>Choose who can access this note</Text>
          </View>
          <View style={styles.visiblePill}>
            <Svg width={12} height={12} viewBox="0 0 20 20" style={styles.lockIcon}>
              <Path d="M5 8V6A5 5 0 0 1 15 6V8" stroke={colors.text} strokeWidth={1.8} fill="none" />
              <Rect x="4" y="8" width="12" height="9" rx="2" stroke={colors.text} strokeWidth={1.8} fill="none" />
            </Svg>
            <Text style={styles.visiblePillText}>{audienceText}</Text>
          </View>
        </TouchableOpacity>
      </ScrollView>

      <NoteAudienceModal
        visible={isAudienceModalOpen}
        onClose={() => setIsAudienceModalOpen(false)}
        selection={audienceSelection}
        divisions={divisions}
        organizationName={organizationName}
        divisionOnly={role !== 'executive'}
        fixedDivisionId={role !== 'executive' ? divisionId : null}
        fixedDivisionName={divisionName}
        onSave={handleSaveAudience}
      />
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
}) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.fieldCard}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={[styles.fieldInput, multiline && styles.fieldInputMultiline]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.placeholder}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
      />
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    backgroundColor: colors.background,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1.2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
  },
  savePill: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 16,
  },
  savePillDisabled: {
    opacity: 0.6,
  },
  savePillText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.primary,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 40,
    gap: 12,
  },
  fieldCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 8,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  fieldInput: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
    padding: 0,
  },
  fieldInputMultiline: {
    minHeight: 72,
    fontWeight: '500',
    lineHeight: 21,
  },
  transcriptCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  transcriptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  transcriptToggle: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.primary,
  },
  transcriptScroll: {
    maxHeight: 180,
    marginTop: 10,
  },
  transcriptBody: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  visibleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  eyeIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  visibleInfo: {
    flex: 1,
  },
  visibleTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text,
  },
  visibleSub: {
    fontSize: 11,
    color: colors.muted,
    marginTop: 2,
  },
  visiblePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    maxWidth: 120,
  },
  lockIcon: {
    marginRight: 4,
  },
  visiblePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text,
  },
});
