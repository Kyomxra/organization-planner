import React, { useEffect, useState } from 'react';
import { useMemo } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { showMessage } from '../../auth/utils/feedback';
import { Rundown, RundownItem } from '../types';
import { supabase } from '../../../lib/supabase';

type RundownItemRow = {
  id: string;
  sort_order: number;
  title: string;
  start_time: string | null;
  duration_minutes: number;
  description: string | null;
};

interface RundownDetailsScreenProps {
  organizationId: string;
  rundown: Rundown | null;
  canEdit?: boolean;
  onBack: () => void;
  onEdit: () => void;
}

export function RundownDetailsScreen({
  organizationId,
  rundown,
  canEdit = true,
  onBack,
  onEdit,
}: RundownDetailsScreenProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [items, setItems] = useState<RundownItem[]>([]);
  const [isLoading, setIsLoading] = useState(Boolean(rundown));
  const rundownId = rundown?.id;

  useEffect(() => {
    let active = true;
    if (!rundownId) {
      setItems([]);
      setIsLoading(false);
      return () => { active = false; };
    }

    setIsLoading(true);
    const loadItems = async () => {
      const { data, error } = await supabase
        .from('rundown_items')
        .select('id, sort_order, title, start_time, duration_minutes, description')
        .eq('organization_id', organizationId)
        .eq('rundown_id', rundownId)
        .order('sort_order');
      if (!active) return;
      if (error) {
        showMessage('Could not load rundown items', error.message);
        setIsLoading(false);
        return;
      }

      const rows = (data ?? []) as unknown as RundownItemRow[];
      setItems(rows.map((row: RundownItemRow) => {
        return {
          id: row.id,
          stepNumber: row.sort_order,
          title: row.title,
          startTime: row.start_time?.slice(0, 5).replace(':', '.') ?? '—',
          durationMinutes: row.duration_minutes,
          description: row.description ?? '',
        };
      }));
      setIsLoading(false);
    };

    void loadItems().catch((error: unknown) => {
      if (!active) return;
      showMessage(
        'Could not load rundown items',
        error instanceof Error ? error.message : 'Could not connect to Supabase.',
      );
      setIsLoading(false);
    });
    return () => { active = false; };
  }, [organizationId, rundownId]);

  const totalMinutes = items.reduce((sum, item) => sum + item.durationMinutes, 0);

  const handleStepPress = (item: RundownItem) => {
    showMessage(
      item.title,
      `${item.startTime} (${item.durationMinutes} min)${item.description ? `\n${item.description}` : ''}`,
    );
  };

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Rundown"
        subtitle="Agenda details"
        onBack={onBack}
        variant="blue"
        rightSlot={canEdit ? (
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.editBtn}
              onPress={onEdit}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Edit rundown"
            >
              <Svg width={14} height={14} viewBox="0 0 24 24" style={styles.editIcon}>
                <Path d="M17 3A2.828 2.828 0 1 1 21 7L7.5 20.5 2 22l1.5-5.5L17 3z" fill="none" stroke={colors.primary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
              <Text style={styles.editBtnText}>Edit</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.bannerCard}>
          <View style={styles.bannerDateBadge}>
            <Text style={styles.bannerMonthText}>ITEMS</Text>
            <Text style={styles.bannerDayText}>{items.length}</Text>
          </View>
          <View style={styles.bannerInfo}>
            <Text style={styles.bannerTitle} numberOfLines={2}>{rundown?.title ?? 'Untitled Rundown'}</Text>
            <Text style={styles.bannerTimePlace}>{rundown?.eventDate ?? 'No event selected'}</Text>
            <Text style={styles.bannerMeta}>{items.length} {items.length === 1 ? 'activity' : 'activities'} · {totalMinutes} min</Text>
          </View>
        </View>

        <View style={styles.timelineHeader}>
          <Text style={styles.timelineHeading}>Agenda timeline</Text>
        </View>

        <View style={styles.timelineContainer}>
          {isLoading ? (
            <Text style={styles.readyText}>Loading agenda…</Text>
          ) : items.length === 0 ? (
            <View style={styles.emptyAgenda}>
              <Text style={styles.emptyAgendaText}>No agenda items yet.</Text>
              {canEdit && (
                <TouchableOpacity onPress={onEdit} activeOpacity={0.8}>
                  <Text style={styles.emptyAgendaAction}>Add the first item</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            items.map((item, index) => {
              const isLast = index === items.length - 1;
              const isFirst = index === 0;
              return (
                <View key={item.id} style={styles.timelineItemRow}>
                  <View style={styles.nodeColumn}>
                    <View style={[styles.nodeCircle, isFirst ? styles.nodeCircleActive : styles.nodeCircleInactive]}>
                      <Text style={[styles.nodeNumber, isFirst ? styles.nodeNumberActive : styles.nodeNumberInactive]}>{item.stepNumber}</Text>
                    </View>
                    {!isLast && <View style={[styles.verticalLine, isFirst ? styles.lineActive : styles.lineLight]} />}
                  </View>

                  <TouchableOpacity style={[styles.timelineCard, isFirst && styles.timelineCardActive]} onPress={() => handleStepPress(item)} activeOpacity={0.88}>
                    <View style={styles.cardHeaderRow}>
                      <Text style={styles.cardTitle}>{item.title}</Text>
                      <Svg width={14} height={14} viewBox="0 0 20 20">
                        <Path d="M7 4L13 10L7 16" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" />
                      </Svg>
                    </View>
                    <View style={styles.timePillRow}>
                      <Text style={styles.timeText}>{item.startTime}</Text>
                      <Text style={styles.durationText}>{item.durationMinutes} min</Text>
                    </View>
                    {!!item.description && <Text style={styles.cardDescription}>{item.description}</Text>}
                  </TouchableOpacity>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  editBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8 },
  editIcon: { marginRight: 6 },
  editBtnText: { fontSize: 12, fontWeight: '800', color: colors.primary },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, gap: 18 },
  bannerCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: colors.border },
  bannerDateBadge: { width: 60, height: 62, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  bannerMonthText: { color: colors.primary, fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  bannerDayText: { color: colors.primary, fontSize: 22, fontWeight: '800', marginTop: 2 },
  bannerInfo: { flex: 1 },
  bannerTitle: { color: colors.text, fontSize: 15, fontWeight: '800', marginBottom: 4 },
  bannerTimePlace: { color: colors.primary, fontSize: 12, fontWeight: '700', marginBottom: 4 },
  bannerMeta: { color: colors.muted, fontSize: 11 },
  timelineHeader: { flexDirection: 'row', alignItems: 'center' },
  timelineHeading: { color: colors.text, fontSize: 15, fontWeight: '800' },
  readyText: { color: colors.muted, fontSize: 12 },
  emptyAgenda: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 18, alignItems: 'center', gap: 8 },
  emptyAgendaText: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  emptyAgendaAction: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  timelineContainer: { gap: 0 },
  timelineItemRow: { flexDirection: 'row', alignItems: 'stretch' },
  nodeColumn: { width: 42, alignItems: 'center' },
  nodeCircle: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  nodeCircleActive: { backgroundColor: colors.primary },
  nodeCircleInactive: { backgroundColor: colors.primarySoft },
  nodeNumber: { fontSize: 12, fontWeight: '800' },
  nodeNumberActive: { color: colors.surface },
  nodeNumberInactive: { color: colors.primary },
  verticalLine: { width: 2, flex: 1, minHeight: 18 },
  lineActive: { backgroundColor: colors.primary },
  lineLight: { backgroundColor: colors.primarySoft },
  timelineCard: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: colors.border },
  timelineCardActive: { borderColor: colors.primary },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { flex: 1, color: colors.text, fontSize: 13, fontWeight: '800' },
  timePillRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 9 },
  timeText: { color: colors.primary, fontSize: 11, fontWeight: '800', backgroundColor: colors.primarySoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  durationText: { color: colors.text, fontSize: 11, fontWeight: '700', backgroundColor: colors.primarySoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  cardDescription: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 9 },
});