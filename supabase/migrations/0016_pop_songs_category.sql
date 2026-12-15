-- Two songs are Pop, not Folklore (0013 backfilled everything as Folklore). Matched by title without
-- case or accents so a stray variant does not skip them. Does nothing on a database without them.
-- updated_at is left alone, as in 0013: it orders the library.
alter table public.songs disable trigger set_songs_updated_at;
update public.songs
set category = 'Pop'
where translate(lower(btrim(title)), 'áéíóúü', 'aeiouu') in ('no te apartes de mi', 'tu misterioso alguien');
alter table public.songs enable trigger set_songs_updated_at;
