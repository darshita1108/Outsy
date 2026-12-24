# Admin Setup & Moderation Guide

OUTSY enforces administrative privileges strictly at the database layer via `admin_roles`, `is_admin()`, `is_super_admin()`, and PostgreSQL RLS.

## Granting the First Super Admin

After your first real user registers and completes onboarding:

1. Find their `id` in **Supabase Dashboard → Authentication → Users**.
2. Execute in the **Supabase SQL Editor** (service role only):

```sql
INSERT INTO admin_roles (user_id, role)
VALUES ('YOUR_USER_UUID_HERE', 'super_admin')
ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin';
```

3. Sign out and sign back in to OUTSY. The **Admin Console** link will now appear inside the Profile tab.

## Role Capabilities

- `moderator`: View analytics, review reports/disputes/verifications, suspend/restore users, cancel plans.
- `admin` / `super_admin`: All moderator capabilities + permanent bans (`super_admin_required_for_ban`). Only `admin`/`super_admin` may modify `admin_roles`.

Every admin action writes an immutable entry to `audit_logs`.
