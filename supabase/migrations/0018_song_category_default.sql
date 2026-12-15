-- New songs are Folklore unless they say otherwise. An admin's insert gets the column default; a
-- non-admin's insert never chooses (see guard_song_category), so it takes the source's category when
-- it is a fork and Folklore when it is not. Existing rows are left as they are.

alter table public.songs alter column category set default 'Folklore';

create or replace function public.guard_song_category()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.category = coalesce(
      (select s.category from public.songs s where s.id = new.forked_from),
      'Folklore'
    );
  elsif new.category is distinct from old.category then
    new.category = old.category;
  end if;
  return new;
end;
$$;
