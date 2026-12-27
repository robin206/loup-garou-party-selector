-- Parties rejoignables par téléphone.
-- Les tables ne sont jamais lues directement par l'application : RLS est active sans aucune
-- règle d'accès, tout passe par les fonctions lg_* ci-dessous. Un téléphone ne reçoit que son rôle.
-- Le script peut être relancé sans perdre les données.

create table if not exists public.lg_meneurs (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table if not exists public.lg_parties (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  meneur uuid not null references auth.users (id) on delete cascade,
  statut text not null default 'inscription' check (statut in ('inscription', 'distribuee')),
  roles jsonb not null default '[]'::jsonb,        -- identifiants des rôles en jeu, un par joueur
  phase text not null default 'setup',
  jour integer not null default 1,
  tirage integer not null default 0,               -- numéro du tirage, augmente à chaque distribution
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lg_joueurs (
  id uuid primary key default gen_random_uuid(),
  partie_id uuid not null references public.lg_parties (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,  -- vide pour un joueur sans téléphone
  prenom text not null check (char_length(prenom) between 1 and 24),
  vivant boolean not null default true,
  created_at timestamptz not null default now(),
  unique (partie_id, user_id)
);
create unique index if not exists lg_joueurs_prenom on public.lg_joueurs (partie_id, lower(prenom));

create table if not exists public.lg_attributions (
  joueur_id uuid primary key references public.lg_joueurs (id) on delete cascade,
  instance_id text not null,                       -- identifiant du personnage dans l'application
  role_id text not null,
  camp text not null check (camp in ('village', 'werewolf', 'solo'))
);

alter table public.lg_meneurs enable row level security;
alter table public.lg_parties enable row level security;
alter table public.lg_joueurs enable row level security;
alter table public.lg_attributions enable row level security;
revoke all on public.lg_meneurs, public.lg_parties, public.lg_joueurs, public.lg_attributions from anon, authenticated;

-- ---------------------------------------------------------------- outils internes

create or replace function public.lg_nettoyer_prenom(p text) returns text
language sql immutable set search_path = '' as
$$ select left(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')), 24) $$;

-- Verrouille la partie et vérifie que l'appelant en est le meneur.
create or replace function public.lg_ma_partie(p_partie uuid) returns public.lg_parties
language plpgsql security definer set search_path = '' as $$
declare v public.lg_parties;
begin
  select * into v from public.lg_parties where id = p_partie and meneur = auth.uid() for update;
  if not found then raise exception 'partie_introuvable'; end if;
  return v;
end $$;

-- Prévient les téléphones que quelque chose a changé, sans dire quoi : chacun relit sa vue.
create or replace function public.lg_signaler(p_partie uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.lg_parties set updated_at = now() where id = p_partie;
  begin
    perform realtime.send('{}'::jsonb, 'maj', 'partie:' || p_partie::text, true);
  exception when others then
    null; -- le direct est un confort, l'application relit aussi à intervalle régulier
  end;
end $$;

create or replace function public.lg_peut_ecouter(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lg_parties p
    where 'partie:' || p.id::text = p_topic
      and (p.meneur = auth.uid()
           or exists (select 1 from public.lg_joueurs j where j.partie_id = p.id and j.user_id = auth.uid()))
  )
$$;

drop policy if exists "lg_ecouter_sa_partie" on realtime.messages;
create policy "lg_ecouter_sa_partie" on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and public.lg_peut_ecouter(realtime.topic()));

-- ---------------------------------------------------------------- meneur

create or replace function public.lg_vue_meneur(p_partie uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v public.lg_parties;
begin
  select * into v from public.lg_parties where id = p_partie and meneur = auth.uid();
  if not found then raise exception 'partie_introuvable'; end if;
  return jsonb_build_object(
    'id', v.id, 'code', v.code, 'statut', v.statut, 'roles', v.roles, 'tirage', v.tirage,
    'joueurs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id, 'prenom', j.prenom, 'telephone', j.user_id is not null,
        'instance_id', a.instance_id, 'role_id', a.role_id) order by j.created_at, j.prenom)
      from public.lg_joueurs j left join public.lg_attributions a on a.joueur_id = j.id
      where j.partie_id = v.id), '[]'::jsonb));
end $$;

create or replace function public.lg_creer_partie(p_roles jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_code text;
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ'; -- sans I, L ni O, faciles à confondre
begin
  if not exists (select 1 from public.lg_meneurs where user_id = auth.uid()) then
    raise exception 'pas_meneur';
  end if;
  delete from public.lg_parties where updated_at < now() - interval '7 days';
  delete from auth.users where is_anonymous is true and created_at < now() - interval '30 days'
    and not exists (select 1 from public.lg_joueurs j where j.user_id = auth.users.id);
  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
      into v_code from generate_series(1, 5);
    begin
      insert into public.lg_parties (code, meneur, roles)
        values (v_code, auth.uid(), coalesce(p_roles, '[]'::jsonb)) returning id into v_id;
      exit;
    exception when unique_violation then null; -- code déjà pris, on en tire un autre
    end;
  end loop;
  return public.lg_vue_meneur(v_id);
end $$;

-- Prépare la partie suivante : les inscrits restent, les rôles précédents disparaissent.
create or replace function public.lg_ouvrir_inscription(p_partie uuid, p_roles jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lg_ma_partie(p_partie);
  delete from public.lg_attributions where joueur_id in (select id from public.lg_joueurs where partie_id = p_partie);
  update public.lg_joueurs set vivant = true where partie_id = p_partie;
  update public.lg_parties set statut = 'inscription', roles = coalesce(p_roles, '[]'::jsonb), phase = 'setup', jour = 1
    where id = p_partie;
  perform public.lg_signaler(p_partie);
  return public.lg_vue_meneur(p_partie);
end $$;

create or replace function public.lg_ajouter_joueur(p_partie uuid, p_prenom text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_prenom text := public.lg_nettoyer_prenom(p_prenom);
begin
  perform public.lg_ma_partie(p_partie);
  if v_prenom = '' then raise exception 'prenom_vide'; end if;
  begin
    insert into public.lg_joueurs (partie_id, prenom) values (p_partie, v_prenom);
  exception when unique_violation then raise exception 'prenom_pris';
  end;
  perform public.lg_signaler(p_partie);
  return public.lg_vue_meneur(p_partie);
end $$;

create or replace function public.lg_retirer_joueur(p_partie uuid, p_joueur uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lg_ma_partie(p_partie);
  delete from public.lg_joueurs where id = p_joueur and partie_id = p_partie;
  perform public.lg_signaler(p_partie);
  return public.lg_vue_meneur(p_partie);
end $$;

-- p_attributions : [{ "joueur_id", "instance_id", "role_id", "camp" }]
create or replace function public.lg_distribuer(p_partie uuid, p_attributions jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_joueurs integer; v_valides integer;
begin
  perform public.lg_ma_partie(p_partie);
  select count(*) into v_joueurs from public.lg_joueurs where partie_id = p_partie;
  select count(distinct j.id) into v_valides
    from jsonb_array_elements(p_attributions) a
    join public.lg_joueurs j on j.id = (a ->> 'joueur_id')::uuid and j.partie_id = p_partie;
  -- Un joueur a pu s'inscrire pendant le tirage : on refuse plutôt que de l'oublier.
  if v_joueurs = 0 or v_valides <> v_joueurs or jsonb_array_length(p_attributions) <> v_joueurs then
    raise exception 'liste_changee';
  end if;
  delete from public.lg_attributions where joueur_id in (select id from public.lg_joueurs where partie_id = p_partie);
  insert into public.lg_attributions (joueur_id, instance_id, role_id, camp)
    select (a ->> 'joueur_id')::uuid, a ->> 'instance_id', a ->> 'role_id', a ->> 'camp'
    from jsonb_array_elements(p_attributions) a;
  update public.lg_joueurs set vivant = true where partie_id = p_partie;
  update public.lg_parties set statut = 'distribuee', phase = 'setup', jour = 1, tirage = tirage + 1,
    roles = (select jsonb_agg(a ->> 'role_id' order by a ->> 'role_id') from jsonb_array_elements(p_attributions) a)
    where id = p_partie;
  perform public.lg_signaler(p_partie);
  return public.lg_vue_meneur(p_partie);
end $$;

-- p_morts et p_camps valent null la nuit : les téléphones n'apprennent rien avant le matin.
-- p_morts : ["instance_id"], p_camps : { "instance_id": "camp" }
create or replace function public.lg_publier_etat(p_partie uuid, p_phase text, p_jour integer, p_morts jsonb, p_camps jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.lg_parties;
begin
  v := public.lg_ma_partie(p_partie);
  if v.statut <> 'distribuee' then return; end if;
  update public.lg_parties set phase = p_phase, jour = p_jour where id = p_partie;
  if p_morts is not null then
    update public.lg_joueurs j set vivant = not (p_morts ? a.instance_id)
      from public.lg_attributions a where a.joueur_id = j.id and j.partie_id = p_partie;
  end if;
  if p_camps is not null then
    update public.lg_attributions a set camp = p_camps ->> a.instance_id
      from public.lg_joueurs j
      where a.joueur_id = j.id and j.partie_id = p_partie and p_camps ? a.instance_id;
  end if;
  perform public.lg_signaler(p_partie);
end $$;

-- ---------------------------------------------------------------- joueur

create or replace function public.lg_vue_joueur(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v public.lg_parties; m public.lg_joueurs; a public.lg_attributions;
begin
  if auth.uid() is null then raise exception 'non_connecte'; end if;
  select * into v from public.lg_parties where code = upper(btrim(p_code));
  if not found then raise exception 'code_inconnu'; end if;
  select * into m from public.lg_joueurs where partie_id = v.id and user_id = auth.uid();
  if m.id is null then
    return jsonb_build_object('code', v.code, 'statut', v.statut, 'roles', v.roles, 'moi', null);
  end if;
  select * into a from public.lg_attributions where joueur_id = m.id;
  return jsonb_build_object(
    'id', v.id, 'code', v.code, 'statut', v.statut, 'roles', v.roles, 'phase', v.phase, 'jour', v.jour, 'tirage', v.tirage,
    'joueurs', (select jsonb_agg(jsonb_build_object('prenom', j.prenom, 'vivant', j.vivant) order by lower(j.prenom))
                from public.lg_joueurs j where j.partie_id = v.id),
    'moi', jsonb_build_object('prenom', m.prenom, 'vivant', m.vivant, 'role_id', a.role_id, 'camp', a.camp));
end $$;

create or replace function public.lg_rejoindre(p_code text, p_prenom text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.lg_parties; m public.lg_joueurs; v_prenom text := public.lg_nettoyer_prenom(p_prenom);
begin
  if auth.uid() is null then raise exception 'non_connecte'; end if;
  if v_prenom = '' then raise exception 'prenom_vide'; end if;
  select * into v from public.lg_parties where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'code_inconnu'; end if;
  select * into m from public.lg_joueurs where partie_id = v.id and user_id = auth.uid();
  begin
    if m.id is not null then
      -- Déjà inscrit : correction du prénom, tant que les rôles ne sont pas distribués.
      if v.statut <> 'inscription' then return public.lg_vue_joueur(v.code); end if;
      update public.lg_joueurs set prenom = v_prenom where id = m.id;
    else
      if (select count(*) from public.lg_joueurs where partie_id = v.id) >= 40 then raise exception 'partie_pleine'; end if;
      insert into public.lg_joueurs (partie_id, user_id, prenom) values (v.id, auth.uid(), v_prenom);
    end if;
  exception when unique_violation then raise exception 'prenom_pris';
  end;
  perform public.lg_signaler(v.id);
  return public.lg_vue_joueur(v.code);
end $$;

-- ---------------------------------------------------------------- droits d'exécution

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'lg\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname not in ('lg_ma_partie', 'lg_signaler', 'lg_nettoyer_prenom') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
