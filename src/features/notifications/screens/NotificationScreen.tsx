import React, { useEffect, useState } from 'react';
import { useMemo } from 'react';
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
    if (item.read_at) return;
    const readAt = new Date().toISOString();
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
  };

  const hasNotifications = notifications.length > 0;

  return (
    <View style={styles.root}>
      <ScreenHeader title="Notifications" onBack={onBack} />

      {isLoading ? (
        <View style={styles.centerContainer}>
          <Text style={styles.emptySubtitle}>Loading notifications…</Text>
        </View>
      ) : hasNotifications ? (
        <ScrollView contentContainerStyle={styles.notificationList}>
          {notifications.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={[styles.notificationCard, !item.read_at && styles.unreadCard]}
              onPress={() => { void markAsRead(item); }}
              activeOpacity={0.8}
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
            </TouchableOpacity>
          ))}
        </ScrollView>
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
