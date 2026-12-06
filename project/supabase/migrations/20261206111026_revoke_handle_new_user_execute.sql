/*
# Revoke direct EXECUTE on handle_new_user

1. Security changes
- The `handle_new_user` trigger function is SECURITY DEFINER and runs only from
  the auth.users trigger. Direct calls via the Data API RPC endpoint are not needed.
- Revoke EXECUTE from PUBLIC, anon and authenticated so only the trigger (owner) runs it.

2. Notes
- No data changes. Does not affect signup flow - the trigger still fires with owner rights.
*/

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
