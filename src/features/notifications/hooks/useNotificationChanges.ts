import { useEffect, useRef } from 'react';
import { supabase } from '../../../lib/supabase';

export interface NotificationRow {
  id: string;
  title: string;
  body: string;
  created_at: string;
  read_at: string | null;
}

interface NotificationChangeHandlers {
  onInsert?: (row: NotificationRow) => void;
  onUpdate?: (row: NotificationRow) => void;
}

/**
 * Listens to live changes on public.notifications for one organization.
 * Realtime respects RLS, so a user only receives their own notifications
 * (policy: user_id = auth.uid()).
 */
export function useNotificationChanges(
  organizationId: string | undefined,
  handlers: NotificationChangeHandlers,
) {
  // Keep the latest handlers without re-subscribing on every render.
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!organizationId) return;

    // Unique channel name, so several screens can listen at the same time.
    const channelName = `notifications:${organizationId}:${Math.random().toString(36).slice(2)}`;
    const filter = `organization_id=eq.${organizationId}`;

    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter },
        (payload) => handlersRef.current.onInsert?.(payload.new as NotificationRow),
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'notifications', filter },
        (payload) => handlersRef.current.onUpdate?.(payload.new as NotificationRow),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [organizationId]);
}