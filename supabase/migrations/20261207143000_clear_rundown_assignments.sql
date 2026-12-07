update public.rundown_items
set assignee_user_id = null
where assignee_user_id is not null;
