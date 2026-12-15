/** The categories an admin can give a song. The library groups songs by whatever category the data
 *  holds; this is only what the picker offers. */
export const SONG_CATEGORIES = ["Folklore", "Pop"] as const;

/** What a new song is filed under (also the column default, supabase/migrations/0018). */
export const DEFAULT_SONG_CATEGORY = "Folklore";
