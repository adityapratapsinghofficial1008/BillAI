# Forward migrations

`npm run migrate` applies `../schema.sql` exactly once (tracked as `001_init`
in the `schema_migrations` table), then applies every `*.sql` file in this
directory in filename order.

Add future schema changes here using numbered names:

```
002_add_usage_source.sql
003_add_team_defaults.sql
```

Guidelines:

- Never edit a migration that has already been applied.
- Make each migration safe to run inside a transaction.
- Use `IF NOT EXISTS` / `IF EXISTS` where practical.
- Do not drop `schema_migrations`.

The base schema is a clean rebuild and intentionally removes the legacy
V0/V1/V2 tables. Run migrations against a Supabase **session/direct**
connection, not the transaction pooler, when possible.
