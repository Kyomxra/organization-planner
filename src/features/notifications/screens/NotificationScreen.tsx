import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../../../theme/ThemeContext';
import type { ThemeColors } from '../../../theme/ThemeContext';
import { showMessage, showToast } from '../../auth/utils/feedback';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { supabase } from '../../../lib/supabase';
import { useNotificationChanges } from '../hooks/useNotificationChanges';

interface NotificationScreenProps {
  organizationId: string;
  onBack: () => void;
}

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  created_at: string;
  read_at: string | null;
}

export function NotificationScreen({ organizationId, onBack }: NotificationScreenProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingIds, setUpdatingIds] = useState<Set<string>>(() => new Set());
  const [isMarkingAllRead, setIsMarkingAllRead] = useState(false);

  useEffect(() => {
    let active = true;
    const loadNotifications = async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('id, title, body, created_at, read_at')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });
      if (!active) return;
      if (error) {
        showMessage('Could not load notifications', error.message);
        setIsLoading(false);
        return;
      }
      setNotifications(data ?? []);
      setIsLoading(false);
    };
    void loadNotifications().catch((error: unknown) => {
      if (!active) return;
      showMessage(
        'Could not load notifications',
        error instanceof Error ? error.message : 'Could not connect to Supabase.',
      );
      setIsLoading(false);
    });
    return () => { active = false; };
  }, [organizationId]);

  // Live updates: new notifications appear without reopening the screen,
  // and read status stays in sync across devices.
  useNotificationChanges(organizationId, {
    onInsert: (row) => setNotifications((current) => (
      current.some((item) => item.id === row.id)
        ? current
        : [
          {
            id: row.id,
            title: row.title,
            body: row.body,
            created_at: row.created_at,
            read_at: row.read_at,
          },
          ...current,
        ]
    )),
    onUpdate: (row) => setNotifications((current) => current.map((item) =>
      item.id === row.id ? { ...item, read_at: row.read_at } : item
    )),
  });

  const markAsRead = async (item: NotificationItem) => {
    if (item.read_at || updatingIds.has(item.id) || isMarkingAllRead) return;
    setUpdatingIds((current) => new Set(current).add(item.id));
    const readAt = new Date().toISOString();
    try {
      const { data, error } = await supabase
        .from('notifications')
        .update({ read_at: readAt })
        .eq('id', item.id)
        .eq('organization_id', organizationId)
        .select('id')
        .maybeSingle();
      if (error || !data) {
        showToast('error', 'Could not mark notification as read', error?.message ?? 'The notification could not be updated.');
        return;
      }
      setNotifications((current) => current.map((notification) =>
        notification.id === item.id ? { ...notification, read_at: readAt } : notification
      ));
      showToast('success', 'Notification updated', 'The notification was marked as read.');
    } catch (error) {
      showToast(
        'error',
        'Could not mark notification as read',
        error instanceof Error ? error.message : 'The notification could not be updated.',
      );
    } finally {
      setUpdatingIds((current) => {
        const next = new Set(current);
        next.delete(item.id);
        return next;
      });
    }
  };

  const markAllAsRead = async () => {
    if (!notifications.some((item) => !item.read_at) || isMarkingAllRead || updatingIds.size > 0) return;
    setIsMarkingAllRead(true);
    const readAt = new Date().toISOString();
    try {
      const { data, error } = await supabase
        .from('notifications')
        .update({ read_at: readAt })
        .eq('organization_id', organizationId)
        .is('read_at', null)
        .select('id');

      if (error) {
        showToast('error', 'Could not mark notifications as read', error.message);
        return;
      }
      if (!data?.length) {
        showToast('error', 'Could not mark notifications as read', 'No unread notifications were updated. Refresh and try again.');
        return;
      }

      const markedIds = new Set(data.map((item) => item.id));
      setNotifications((current) => current.map((item) => (
        markedIds.has(item.id) ? { ...item, read_at: readAt } : item
      )));
      showToast('success', 'Notifications updated', 'All notifications were marked as read.');
    } catch (error) {
      showToast(
        'error',
        'Could not mark notifications as read',
        error instanceof Error ? error.message : 'The notifications could not be updated.',
      );
    } finally {
      setIsMarkingAllRead(false);
    }
  };

  const hasNotifications = notifications.length > 0;
  const unreadCount = notifications.filter((item) => !item.read_at).length;

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Notifications"
        onBack={onBack}
      />

      {isLoading ? (
        <View style={styles.centerContainer}>
          <Text style={styles.emptySubtitle}>Loading notifications…</Text>
        </View>
      ) : hasNotifications ? (
        <View style={styles.notificationContent}>
          <View style={styles.markAllRow}>
            <View style={styles.markAllSummary}>
              <Text style={styles.markAllTitle}>
                {unreadCount > 0 ? 'Unread notifications' : 'No unread notifications'}
              </Text>
              <Text style={styles.markAllSubtitle}>
                {unreadCount > 0 ? `${unreadCount} need your attention` : 'All caught up'}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.markAllButton, unreadCount === 0 && styles.disabledAction]}
              onPress={() => { void markAllAsRead(); }}
              disabled={unreadCount === 0 || isMarkingAllRead || updatingIds.size > 0}
              accessibilityRole="button"
              accessibilityLabel="Mark all notifications as read"
            >
              <Text style={[styles.markAllButtonText, unreadCount === 0 && styles.disabledActionText]}>
                {isMarkingAllRead ? 'Marking…' : unreadCount > 0 ? 'Mark all as read' : 'All read'}
              </Text>
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.notificationList}>
            {notifications.map((item) => (
              <View
                key={item.id}
                style={[styles.notificationCard, !item.read_at && styles.unreadCard]}
              >
                <View style={styles.notificationHeader}>
                  <Text style={styles.notificationTitle}>{item.title}</Text>
                  {!item.read_at && <View style={styles.unreadDot} />}
                </View>
                <Text style={styles.notificationBody}>{item.body}</Text>
                <Text style={styles.notificationDate}>
                  {new Date(item.created_at).toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </Text>
                {!item.read_at ? (
                  <TouchableOpacity
                    style={styles.markReadButton}
                    onPress={() => { void markAsRead(item); }}
                    disabled={updatingIds.has(item.id) || isMarkingAllRead}
                    accessibilityRole="button"
                    accessibilityLabel={`Mark "${item.title}" as read`}
                  >
                    <Text style={styles.markReadButtonText}>
                      {updatingIds.has(item.id) ? 'Marking…' : 'Mark as read'}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.readStatus}>Read</Text>
                )}
              </View>
            ))}
          </ScrollView>
        </View>
      ) : (
        <View style={styles.centerContainer}>
          <Text style={styles.emptyTitle}>No notifications yet</Text>
          <Text style={styles.emptySubtitle}>Updates from your organization will appear here.</Text>
        </View>
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
    paddingBottom: 24,
  },
  notificationList: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
    gap: 12,
  },
  notificationContent: {
    flex: 1,
  },
  markAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  markAllSummary: {
    flex: 1,
  },
  markAllTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  markAllSubtitle: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 2,
  },
  notificationCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 16,
  },
  unreadCard: {
    borderColor: colors.primaryMuted,
    backgroundColor: colors.primarySoft,
  },
  notificationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  notificationTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  notificationBody: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  notificationDate: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 10,
  },
  markAllButton: {
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.primary,
  },
  markAllButtonText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: '700',
  },
  disabledAction: {
    backgroundColor: colors.surfaceSubtle,
  },
  disabledActionText: {
    color: colors.muted,
  },
  markReadButton: {
    alignSelf: 'stretch',
    minHeight: 42,
    justifyContent: 'center',
    marginTop: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
  },
  markReadButtonText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  readStatus: {
    alignSelf: 'flex-start',
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 12,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 8,
    backgroundColor: colors.primary,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.2,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: colors.muted,
    textAlign: 'center',
  },
});
