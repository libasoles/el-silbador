-- Hardening from the December 2026 security review.

-- 1. The shape of `songs.content`. Anyone with an account can write any JSON there through the API,
-- and a public song is shown to everyone who opens its link or keeps it among their favorites. The
-- client already reads content defensively (src/data/storedContent.ts); these checks stop the
-- wrong top-level types from being stored at all. A key may be absent (older songs lack some), but
-- when present it has the type the editor writes.
--
-- NOT VALID, like 0014: an existing row never blocks the migration, and every insert and update from
-- now on is checked.
alter table public.songs
  add constraint songs_content_shape check (
    jsonb_typeof(content) = 'object'
    and coalesce(jsonb_typeof(content -> 'title'), 'string') = 'string'
    and coalesce(jsonb_typeof(content -> 'author'), 'string') = 'string'
    and coalesce(jsonb_typeof(content -> 'lyricsText'), 'string') = 'string'
    and coalesce(jsonb_typeof(content -> 'song'), 'array') = 'array'
    and coalesce(jsonb_typeof(content -> 'bisGroups'), 'array') = 'array'
    and coalesce(jsonb_typeof(content -> 'merges'), 'array') = 'array'
    and coalesce(jsonb_typeof(content -> 'cells'), 'object') = 'object'
    and coalesce(jsonb_typeof(content -> 'chordVariants'), 'object') = 'object'
    and coalesce(jsonb_typeof(content -> 'pitchDirections'), 'object') = 'object'
    and coalesce(jsonb_typeof(content -> 'tabs'), 'object') = 'object'
  ) not valid;

-- 2. How many songs one account may keep. Content is capped at ~1 MB per song (0014), but without a
-- count anyone could sign up and fill the database. Admins load the catalog and are not limited;
-- neither are the SQL editor and the service role, which run as other roles.
create or replace function public.song_limit_per_user()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 500;
$$;

create or replace function public.guard_song_count()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;

  if (select count(*) from public.songs s where s.owner_id = new.owner_id) >= public.song_limit_per_user() then
    raise exception 'Llegaste al máximo de % canciones por cuenta.', public.song_limit_per_user()
      using errcode = '54000';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_songs_count on public.songs;
create trigger guard_songs_count
  before insert on public.songs
  for each row execute function public.guard_song_count();

-- 3. Profiles. 0001 let every signed-in user read every profile, including `role`, which listed who
-- the administrators are. The app only ever reads the caller's own profile; admins may still read
-- them all. is_admin() is SECURITY DEFINER, so calling it here does not recurse into this policy.
drop policy if exists "Authenticated users can read profiles" on public.profiles;
drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
