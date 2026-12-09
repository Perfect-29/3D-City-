alter table public.projects
  add column if not exists research text,
  add column if not exists wireframe_urls text[] not null default '{}',
  add column if not exists visual_design text,
  add column if not exists iterations text,
  add column if not exists final_result text,
  add column if not exists technical_decisions text,
  add column if not exists screenshot_urls text[] not null default '{}';
