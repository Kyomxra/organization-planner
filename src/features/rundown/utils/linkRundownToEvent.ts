import { supabase } from '../../../lib/supabase';
import { showMessage } from '../../auth/utils/feedback';

export async function linkRundownToEvent(
  organizationId: string,
  rundownId: string,
  eventId: string | null,
): Promise<boolean> {
  const failureTitle = eventId ? 'Could not attach rundown' : 'Could not remove rundown';
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    showMessage(failureTitle, userError?.message ?? 'Sign in again and retry.');
    return false;
  }

  const { data, error } = await supabase
    .from('rundowns')
    .update({ event_id: eventId })
    .eq('organization_id', organizationId)
    .eq('id', rundownId)
    .select('id')
    .maybeSingle();

  if (error || !data) {
    showMessage(
      failureTitle,
      error?.message ?? 'You may not have permission to change this rundown.',
    );
    return false;
  }

  return true;
}
