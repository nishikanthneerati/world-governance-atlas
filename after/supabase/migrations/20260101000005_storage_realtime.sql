-- AFTER — Storage buckets, Storage policies and Realtime
-- All buckets are private. Files are only ever served through short-lived signed URLs,
-- and creating a signed URL requires passing the SELECT policy below.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('photos', 'photos', false, 8388608, array['image/jpeg','image/png','image/webp']),
  ('chat-media', 'chat-media', false, 10485760,
     array['image/jpeg','image/png','image/webp','audio/webm','audio/ogg','audio/mp4','audio/mpeg']),
  ('verification', 'verification', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- photos/{user_id}/{file}
create policy photos_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy photos_select_allowed on storage.objects for select to authenticated
  using (
    bucket_id = 'photos'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.can_view_photo(name))
  );

-- chat-media/{conversation_id}/{sender_id}/{file}
create policy chat_media_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.can_send_message(((storage.foldername(name))[1])::uuid)
  );
create policy chat_media_select on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-media'
    and public.is_conversation_participant(((storage.foldername(name))[1])::uuid)
  );
create policy chat_media_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[2] = auth.uid()::text);

-- verification/{user_id}/{file}: the owner uploads, only moderators can view.
create policy verification_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'verification' and (storage.foldername(name))[1] = auth.uid()::text);
create policy verification_select on storage.objects for select to authenticated
  using (
    bucket_id = 'verification'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );
create policy verification_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'verification' and (storage.foldername(name))[1] = auth.uid()::text);

-- Realtime: row changes (still filtered by each table's RLS).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- Realtime: private broadcast channels "chat:{conversation_id}" for typing and read signals.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'realtime' and table_name = 'messages') then
    execute $p$
      create policy chat_channel_participants on realtime.messages for all to authenticated
      using (
        realtime.topic() like 'chat:%'
        and public.is_conversation_participant((split_part(realtime.topic(), ':', 2))::uuid)
      )
      with check (
        realtime.topic() like 'chat:%'
        and public.is_conversation_participant((split_part(realtime.topic(), ':', 2))::uuid)
      )
    $p$;
  end if;
end $$;
