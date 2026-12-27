-- La vue du joueur donne le rôle des morts, et seulement des morts.
-- Les inscrits arrivés après le tirage n'apparaissent pas parmi les joueurs de la partie en cours.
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
    'joueurs', (select coalesce(jsonb_agg(
                  case when j.vivant then jsonb_build_object('prenom', j.prenom, 'vivant', true)
                       else jsonb_build_object('prenom', j.prenom, 'vivant', false, 'role_id', att.role_id) end
                  order by lower(j.prenom)), '[]'::jsonb)
                from public.lg_joueurs j left join public.lg_attributions att on att.joueur_id = j.id
                where j.partie_id = v.id and (v.statut = 'inscription' or att.joueur_id is not null)),
    'moi', jsonb_build_object('prenom', m.prenom, 'vivant', m.vivant, 'role_id', a.role_id, 'camp', a.camp));
end $$;

revoke all on function public.lg_vue_joueur(text) from public, anon;
grant execute on function public.lg_vue_joueur(text) to authenticated;
