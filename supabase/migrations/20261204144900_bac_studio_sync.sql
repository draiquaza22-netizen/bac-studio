begin;

create schema bac_private;
revoke all on schema bac_private from public, anon, authenticated;
grant usage on schema bac_private to authenticated;

create sequence bac_private.change_seq as bigint;

create table bac_private.record_identity (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  primary key (user_id, id)
);

create table public.bac_records (
  user_id uuid not null,
  id uuid not null,
  version integer not null check (version > 0),
  change_seq bigint not null check (change_seq > 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  primary key (user_id, id),
  foreign key (user_id, id) references bac_private.record_identity(user_id, id) on delete cascade
);
create index bac_records_change_idx on public.bac_records (user_id, change_seq);

create table bac_private.record_links (
  user_id uuid not null,
  source_id uuid not null,
  target_id uuid not null,
  primary key (user_id, source_id, target_id),
  foreign key (user_id, source_id) references public.bac_records(user_id, id) on delete cascade,
  foreign key (user_id, target_id) references bac_private.record_identity(user_id, id) on delete cascade,
  check (source_id <> target_id)
);
create index bac_links_target_idx on bac_private.record_links (user_id, target_id);

create table bac_private.applied_operations (
  user_id uuid not null,
  operation_id uuid not null,
  record_id uuid not null,
  payload_digest bytea not null check (octet_length(payload_digest) = 32),
  version integer not null check (version > 0),
  primary key (user_id, operation_id),
  foreign key (user_id, record_id) references public.bac_records(user_id, id) on delete cascade
);
create index bac_applied_record_idx on bac_private.applied_operations (user_id, record_id);

alter table public.bac_records enable row level security;
alter table bac_private.record_identity enable row level security;
alter table bac_private.record_links enable row level security;
alter table bac_private.applied_operations enable row level security;

revoke all on public.bac_records from public, anon, authenticated;
grant select on public.bac_records to authenticated;
create policy bac_read_own_records on public.bac_records
  for select to authenticated using ((select auth.uid()) = user_id);

-- These helpers live in an unexposed schema. The caller never supplies
-- an owner. RPC wrappers remain security invoker.
create function bac_private.reserve_record_ids(p_owner uuid, p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account uuid := auth.uid();
begin
  if account is null or account is distinct from p_owner then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_ids is null or cardinality(p_ids) > 500 or array_position(p_ids, null) is not null then
    raise exception 'Invalid record identifiers' using errcode = '22023';
  end if;

  insert into bac_private.record_identity(user_id, id)
  select account, candidate from unnest(p_ids) as candidate
  on conflict do nothing;
end;
$$;

create function bac_private.valid_timestamp(value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(value ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$'
    and pg_input_is_valid(value, 'timestamp with time zone'), false)
$$;
revoke all on function bac_private.valid_timestamp(text) from public, anon, authenticated;

create function bac_private.apply_record(p_owner uuid, p_id uuid, p_operation uuid, p_expected_version integer, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  account uuid := auth.uid();
  saved public.bac_records%rowtype;
  prior bac_private.applied_operations%rowtype;
  next_version integer;
  digest bytea;
  related_ids uuid[];
begin
  if account is null or account is distinct from p_owner then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_expected_version is null or p_expected_version < 0 or p_id is null or p_operation is null then
    raise exception 'Invalid operation' using errcode = '22023';
  end if;
  if p_payload is null or octet_length(p_payload::text) > 1100000
      or jsonb_typeof(p_payload) <> 'object'
      or p_payload - array['id', 'kind', 'title', 'body', 'fields', 'links', 'objectId', 'createdAt', 'updatedAt', 'deletedAt'] <> '{}'::jsonb
      or p_payload->>'id' is distinct from p_id::text
      or coalesce(p_payload->>'kind', '') not in (
        'work', 'author', 'movement', 'character', 'cursive', 'reading', 'quote',
        'argument', 'plan', 'device', 'grammar', 'methodology', 'document', 'theme',
        'mindmap', 'template', 'topic', 'copy', 'event', 'writing', 'oral',
        'review', 'session', 'exercise', 'settings'
      )
      or coalesce(char_length(btrim(p_payload->>'title')), 0) not between 1 and 240
      or jsonb_typeof(p_payload->'title') is distinct from 'string'
      or jsonb_typeof(p_payload->'body') is distinct from 'string'
      or jsonb_typeof(p_payload->'fields') is distinct from 'object'
      or jsonb_typeof(p_payload->'links') is distinct from 'array'
      or (p_payload ? 'objectId' and coalesce(p_payload->>'objectId', '') not in ('theatre', 'poesie', 'roman', 'idees'))
      or not bac_private.valid_timestamp(p_payload->>'createdAt')
      or not bac_private.valid_timestamp(p_payload->>'updatedAt')
      or (p_payload ? 'deletedAt' and not bac_private.valid_timestamp(p_payload->>'deletedAt'))
  then
    raise exception 'Invalid record payload' using errcode = '22023';
  end if;

  if jsonb_array_length(p_payload->'links') > 250 then
    raise exception 'Too many record links' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct link::uuid), '{}'::uuid[]) into related_ids
  from jsonb_array_elements_text(p_payload->'links') as link;

  digest := sha256(convert_to(p_payload::text, 'UTF8'));

  -- Serializing a single account keeps change sequences commit-ordered for
  -- that account and makes version checks and operation receipt creation atomic.
  perform pg_advisory_xact_lock(hashtextextended(account::text, 57172));
  select * into prior from bac_private.applied_operations
  where user_id = account and operation_id = p_operation;
  if found then
    if prior.record_id <> p_id or prior.payload_digest <> digest then
      raise exception 'Operation identifier was already used' using errcode = '22023';
    end if;
    return jsonb_build_object('result', 'applied', 'version', prior.version);
  end if;

  select * into saved from public.bac_records where user_id = account and id = p_id;
  if coalesce(saved.version, 0) <> p_expected_version then
    return jsonb_build_object('result', 'conflict', 'version', coalesce(saved.version, 0), 'payload', saved.payload);
  end if;

  if saved.payload is not null and saved.payload->>'kind' <> p_payload->>'kind' then
    raise exception 'Record kind cannot change' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(related_ids) as candidate
    where candidate is null or candidate = p_id or not exists (
      select 1 from bac_private.record_identity
      where user_id = account and id = candidate
    )
  ) then
    raise exception 'A record link is invalid or absent from your workspace' using errcode = '23503';
  end if;

  insert into bac_private.record_identity (user_id, id)
  values (account, p_id)
  on conflict do nothing;
  next_version := p_expected_version + 1;
  insert into public.bac_records (user_id, id, version, change_seq, payload)
  values (account, p_id, next_version, nextval('bac_private.change_seq'), p_payload)
  on conflict (user_id, id) do update
  set version = excluded.version, change_seq = excluded.change_seq, payload = excluded.payload;

  delete from bac_private.record_links where user_id = account and source_id = p_id;
  insert into bac_private.record_links (user_id, source_id, target_id)
  select account, p_id, target from unnest(related_ids) as target;

  insert into bac_private.applied_operations (user_id, operation_id, record_id, payload_digest, version)
  values (account, p_operation, p_id, digest, next_version);

  return jsonb_build_object('result', 'applied', 'version', next_version);
end;
$$;

create function public.bac_reserve_record_ids(p_owner uuid, p_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$ select bac_private.reserve_record_ids(p_owner, p_ids) $$;

create function public.bac_apply_record(p_owner uuid, p_id uuid, p_operation uuid, p_expected_version integer, p_payload jsonb)
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select bac_private.apply_record(p_owner, p_id, p_operation, p_expected_version, p_payload) $$;

revoke all on function bac_private.reserve_record_ids(uuid, uuid[]) from public, anon, authenticated;
revoke all on function bac_private.apply_record(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated;
revoke all on function public.bac_reserve_record_ids(uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.bac_apply_record(uuid, uuid, uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function bac_private.reserve_record_ids(uuid, uuid[]) to authenticated;
grant execute on function bac_private.apply_record(uuid, uuid, uuid, integer, jsonb) to authenticated;
grant execute on function public.bac_reserve_record_ids(uuid, uuid[]) to authenticated;
grant execute on function public.bac_apply_record(uuid, uuid, uuid, integer, jsonb) to authenticated;

commit;
