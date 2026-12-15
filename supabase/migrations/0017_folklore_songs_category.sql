-- Songs added after 0013's backfill have no category. These are Folklore. Matched by title without
-- case or accents (and ñ as n) so a stray variant does not skip them, and only where the category is
-- still empty so a song already marked (e.g. Pop in 0016) is never overwritten. Does nothing on a
-- database without them. updated_at is left alone, as in 0013: it orders the library.
alter table public.songs disable trigger set_songs_updated_at;
update public.songs
set category = 'Folklore'
where category is null
  and translate(lower(btrim(title)), 'áéíóúüñ', 'aeiouun') in (
    'tristeza',
    'el boyero',
    'para volver a sonar',
    'posadena linda',
    'mi dicha lejana',
    'oracion del remanso',
    'chacarera del sufrido',
    'chacarera de un triste',
    'zamba para un bohemio guitarrero'
  );
alter table public.songs enable trigger set_songs_updated_at;
