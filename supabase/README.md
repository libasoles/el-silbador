# Supabase migrations

Once a Supabase project exists, link this repository and apply the versioned migrations. Without
`--remote` (formerly `--linked`) the CLI targets the local stack, so always pass it for the hosted
project:

```sh
supabase link
supabase migration list --remote   # an empty `remote` column marks a pending migration
supabase db push --remote          # asks for confirmation; add --yes only in non-interactive runs
```

After the intended administrator has signed in once (so the `profiles` trigger has created their row), assign that role manually:

```sql
update profiles set role = 'admin' where id = '<uuid>';
```
