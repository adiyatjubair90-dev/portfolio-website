-- =====================================================================
-- Portfolio CMS — database schema, security rules and file storage
-- Run this once in the Supabase SQL Editor (safe to re-run).
--
-- Security model
--   * Anyone (the public site) may READ portfolio content.
--   * Only a signed-in user listed in public.admins may CREATE, UPDATE or
--     DELETE anything — enforced by Postgres Row-Level Security, so it holds
--     even if someone calls the API directly with the public anon key.
--   * Uploads are restricted the same way, by bucket, file type and size.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Admin allow-list
-- ---------------------------------------------------------------------
create table if not exists public.admins (
    user_id    uuid primary key references auth.users (id) on delete cascade,
    created_at timestamptz not null default now()
);

alter table public.admins enable row level security;
revoke all on table public.admins from anon, authenticated;
-- No policies: nobody can read or change this table through the API.
-- Add your admin account from the SQL editor (see SETUP.md).

-- True when the caller's JWT belongs to a user in public.admins.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.admins where user_id = auth.uid()
    );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Shared trigger helpers
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

-- New rows go to the end of the list unless an order is given.
create or replace function public.set_display_order()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
    next_order integer;
begin
    if new.display_order is null then
        execute format('select coalesce(max(display_order), 0) + 1 from %I.%I',
                       tg_table_schema, tg_table_name)
            into next_order;
        new.display_order := next_order;
    end if;
    return new;
end;
$$;

-- Trim text and collapse runs of spaces/tabs (newlines are kept).
create or replace function public.clean_text(value text)
returns text
language sql
immutable
set search_path = ''
as $$
    select nullif(btrim(regexp_replace(value, '[ \t]+', ' ', 'g')), '');
$$;

-- Patterns for stored links:
--   files:  an https URL (Supabase Storage / external) or a path inside the
--           repo's assets/ folder (existing images and PDFs)
--   repo:   an http(s) URL — never javascript:, data:, etc.

-- ---------------------------------------------------------------------
-- About Me (exactly one row)
-- ---------------------------------------------------------------------
create table if not exists public.about (
    id          smallint primary key default 1 check (id = 1),
    description text not null check (char_length(description) between 1 and 5000),
    updated_at  timestamptz not null default now()
);

create or replace function public.clean_about()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.description := btrim(new.description, E' \t\r\n');
    return new;
end;
$$;

drop trigger if exists about_clean on public.about;
create trigger about_clean before insert or update on public.about
    for each row execute function public.clean_about();
drop trigger if exists about_touch on public.about;
create trigger about_touch before update on public.about
    for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Skills (tags, grouped into the three existing categories)
-- ---------------------------------------------------------------------
create table if not exists public.skills (
    id            bigint generated always as identity primary key,
    name          text not null check (char_length(name) between 1 and 80),
    category      text not null check (category in ('languages', 'tools', 'coursework')),
    display_order integer not null,
    created_at    timestamptz not null default now()
);

-- Duplicate prevention is case-insensitive: "Java" and "java " collide.
create unique index if not exists skills_name_unique on public.skills (lower(name));

create or replace function public.clean_skill()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.name := public.clean_text(new.name);
    return new;
end;
$$;

drop trigger if exists skills_clean on public.skills;
create trigger skills_clean before insert or update on public.skills
    for each row execute function public.clean_skill();
drop trigger if exists skills_order on public.skills;
create trigger skills_order before insert on public.skills
    for each row execute function public.set_display_order();

-- ---------------------------------------------------------------------
-- Experience
-- ---------------------------------------------------------------------
create table if not exists public.experiences (
    id               bigint generated always as identity primary key,
    company_title    text not null check (char_length(company_title) between 1 and 120),
    position         text not null check (char_length(position) between 1 and 120),
    description      text not null check (char_length(description) between 1 and 5000),
    company_logo_url text check (
        company_logo_url is null or (
            char_length(company_logo_url) <= 1000
            and company_logo_url ~ '^(https://[^\s"''<>]+|assets/[A-Za-z0-9._/-]+)$'
            and company_logo_url !~ '\.\.'
        )
    ),
    display_order    integer not null,
    created_at       timestamptz not null default now(),
    updated_at       timestamptz not null default now()
);

create or replace function public.clean_experience()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.company_title    := public.clean_text(new.company_title);
    new.position         := public.clean_text(new.position);
    new.description      := btrim(new.description, E' \t\r\n');
    new.company_logo_url := nullif(btrim(new.company_logo_url), '');
    return new;
end;
$$;

drop trigger if exists experiences_clean on public.experiences;
create trigger experiences_clean before insert or update on public.experiences
    for each row execute function public.clean_experience();
drop trigger if exists experiences_order on public.experiences;
create trigger experiences_order before insert on public.experiences
    for each row execute function public.set_display_order();
drop trigger if exists experiences_touch on public.experiences;
create trigger experiences_touch before update on public.experiences
    for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Featured projects
-- ---------------------------------------------------------------------
create table if not exists public.projects (
    id             bigint generated always as identity primary key,
    title          text not null check (char_length(title) between 1 and 150),
    description    text not null check (char_length(description) between 1 and 5000),
    banner_url     text check (
        banner_url is null or (
            char_length(banner_url) <= 1000
            and banner_url ~ '^(https://[^\s"''<>]+|assets/[A-Za-z0-9._/-]+)$'
            and banner_url !~ '\.\.'
        )
    ),
    repository_url text check (
        repository_url is null or (
            char_length(repository_url) <= 500
            and repository_url ~* '^https?://[^\s"''<>]+$'
        )
    ),
    report_url     text check (
        report_url is null or (
            char_length(report_url) <= 1000
            and report_url ~ '^(https://[^\s"''<>]+|assets/[A-Za-z0-9._/-]+)$'
            and report_url !~ '\.\.'
        )
    ),
    technologies   text[] not null default '{}' check (cardinality(technologies) <= 20),
    display_order  integer not null,
    created_at     timestamptz not null default now(),
    updated_at     timestamptz not null default now()
);

create or replace function public.clean_project()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
    tech text;
begin
    new.title          := public.clean_text(new.title);
    new.description    := btrim(new.description, E' \t\r\n');
    new.banner_url     := nullif(btrim(new.banner_url), '');
    new.repository_url := nullif(btrim(new.repository_url), '');
    new.report_url     := nullif(btrim(new.report_url), '');

    -- Trim each technology, drop blanks and case-insensitive duplicates.
    new.technologies := coalesce((
        select array_agg(t order by first_pos)
        from (
            select min(public.clean_text(raw)) as t, min(pos) as first_pos
            from unnest(coalesce(new.technologies, '{}')) with ordinality as u(raw, pos)
            where public.clean_text(raw) is not null
            group by lower(public.clean_text(raw))
        ) dedup
    ), '{}');

    foreach tech in array new.technologies loop
        if char_length(tech) > 40 then
            raise exception 'Technology "%" is longer than 40 characters', tech
                using errcode = 'check_violation';
        end if;
    end loop;
    return new;
end;
$$;

drop trigger if exists projects_clean on public.projects;
create trigger projects_clean before insert or update on public.projects
    for each row execute function public.clean_project();
drop trigger if exists projects_order on public.projects;
create trigger projects_order before insert on public.projects
    for each row execute function public.set_display_order();
drop trigger if exists projects_touch on public.projects;
create trigger projects_touch before update on public.projects
    for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Row-Level Security: public read, admin-only write
-- ---------------------------------------------------------------------
alter table public.about       enable row level security;
alter table public.skills      enable row level security;
alter table public.experiences enable row level security;
alter table public.projects    enable row level security;

-- Table privileges (defence in depth; RLS below is the real gate).
revoke all on table public.about, public.skills, public.experiences, public.projects
    from anon, authenticated;
grant select on table public.about, public.skills, public.experiences, public.projects
    to anon, authenticated;
grant update on table public.about to authenticated;
grant insert, update, delete on table public.skills, public.experiences, public.projects
    to authenticated;

-- about
drop policy if exists "about: public read"   on public.about;
drop policy if exists "about: admin update"  on public.about;
create policy "about: public read"  on public.about for select
    to anon, authenticated using (true);
create policy "about: admin update" on public.about for update
    to authenticated using (public.is_admin()) with check (public.is_admin());

-- skills / experiences / projects share the same rules
do $$
declare
    t text;
begin
    foreach t in array array['skills', 'experiences', 'projects'] loop
        execute format('drop policy if exists "%1$s: public read"  on public.%1$I', t);
        execute format('drop policy if exists "%1$s: admin insert" on public.%1$I', t);
        execute format('drop policy if exists "%1$s: admin update" on public.%1$I', t);
        execute format('drop policy if exists "%1$s: admin delete" on public.%1$I', t);

        execute format('create policy "%1$s: public read" on public.%1$I for select
                        to anon, authenticated using (true)', t);
        execute format('create policy "%1$s: admin insert" on public.%1$I for insert
                        to authenticated with check (public.is_admin())', t);
        execute format('create policy "%1$s: admin update" on public.%1$I for update
                        to authenticated using (public.is_admin()) with check (public.is_admin())', t);
        execute format('create policy "%1$s: admin delete" on public.%1$I for delete
                        to authenticated using (public.is_admin())', t);
    end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- File storage: three public-read buckets, admin-only writes
-- Size and MIME limits are enforced by Supabase Storage on upload.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
    ('logos',   'logos',   true,  2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']),
    ('banners', 'banners', true,  5242880, array['image/png', 'image/jpeg', 'image/webp']),
    ('reports', 'reports', true, 20971520, array['application/pdf'])
on conflict (id) do update set
    public             = excluded.public,
    file_size_limit    = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Allowed file extensions per bucket (checked in addition to the MIME type).
create or replace function public.portfolio_file_allowed(bucket text, object_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
    select case bucket
        when 'logos'   then lower(storage.extension(object_name)) in ('png', 'jpg', 'jpeg', 'webp', 'svg')
        when 'banners' then lower(storage.extension(object_name)) in ('png', 'jpg', 'jpeg', 'webp')
        when 'reports' then lower(storage.extension(object_name)) = 'pdf'
        else false
    end;
$$;

drop policy if exists "portfolio files: admin read"   on storage.objects;
drop policy if exists "portfolio files: admin insert" on storage.objects;
drop policy if exists "portfolio files: admin update" on storage.objects;
drop policy if exists "portfolio files: admin delete" on storage.objects;

-- Public buckets serve files by URL without a policy; this one lets the
-- admin dashboard list/remove objects.
create policy "portfolio files: admin read" on storage.objects for select
    to authenticated
    using (bucket_id in ('logos', 'banners', 'reports') and public.is_admin());

create policy "portfolio files: admin insert" on storage.objects for insert
    to authenticated
    with check (
        bucket_id in ('logos', 'banners', 'reports')
        and public.is_admin()
        and public.portfolio_file_allowed(bucket_id, name)
    );

create policy "portfolio files: admin update" on storage.objects for update
    to authenticated
    using (bucket_id in ('logos', 'banners', 'reports') and public.is_admin())
    with check (
        bucket_id in ('logos', 'banners', 'reports')
        and public.is_admin()
        and public.portfolio_file_allowed(bucket_id, name)
    );

create policy "portfolio files: admin delete" on storage.objects for delete
    to authenticated
    using (bucket_id in ('logos', 'banners', 'reports') and public.is_admin());
