-- Public RLS policies call is_admin(); anon must execute it to evaluate to false.
grant execute on function public.is_admin() to anon;
