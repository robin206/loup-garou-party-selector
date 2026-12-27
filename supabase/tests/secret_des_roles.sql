-- Vérifie qu'un joueur ne peut lire que son rôle. S'arrête à la première erreur.
\set ON_ERROR_STOP on
insert into auth.users (id, email, is_anonymous) values
 ('00000000-0000-0000-0000-000000000001', 'meneur@test', false), ('00000000-0000-0000-0000-000000000002', null, true),
 ('00000000-0000-0000-0000-000000000003', null, true), ('00000000-0000-0000-0000-000000000004', null, true);
insert into public.lg_meneurs values ('00000000-0000-0000-0000-000000000001');
create function pg_temp.est(ok boolean, nom text) returns void language plpgsql as $$ begin if ok is not true then raise exception 'ECHEC : %', nom; end if; raise notice 'ok   %', nom; end $$;
create function pg_temp.refuse(q text, attendu text, nom text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm like '%' || attendu || '%' then raise notice 'ok   %', nom; return; end if;
    raise exception 'ECHEC : % (%)', nom, sqlerrm; end;
  raise exception 'ECHEC : % (accepté)', nom;
end $$;
create temp table t (partie uuid, code text); grant all on t to authenticated;
set role authenticated;
-- un joueur anonyme ne peut pas créer de partie
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select pg_temp.refuse($$select public.lg_creer_partie('[]')$$, 'pas_meneur', 'création réservée au meneur');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into t select (v->>'id')::uuid, v->>'code' from public.lg_creer_partie('["werewolf","seer","villager"]') v;
select public.lg_ajouter_joueur(partie, '  Mamie   Jo ') from t;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select public.lg_rejoindre(lower(code), 'Léa') from t;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.refuse(format('select public.lg_rejoindre(%L, %L)', code, 'léa'), 'prenom_pris', 'prénom en double refusé') from t;
select pg_temp.refuse(format('select public.lg_rejoindre(%L, %L)', code, 'Mamie Jo'), 'prenom_pris', 'un téléphone ne prend pas la place d''un joueur sans téléphone') from t;
select public.lg_rejoindre(code, 'Tom') from t;
-- tirage
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.refuse(format('select public.lg_distribuer(%L, %L)', partie, '[]'), 'liste_changee', 'tirage incomplet refusé') from t;
create temp table attr as select jsonb_agg(jsonb_build_object('joueur_id', j->>'id', 'instance_id', r, 'role_id', r, 'camp', case r when 'werewolf' then 'werewolf' else 'village' end)) a
 from t, jsonb_array_elements(public.lg_vue_meneur(partie)->'joueurs') j,
 lateral (select case j->>'prenom' when 'Léa' then 'werewolf' when 'Tom' then 'seer' else 'villager' end r) x;
select public.lg_distribuer(partie, a) from t, attr;
-- chacun son rôle
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select pg_temp.est(public.lg_vue_joueur(code)->'moi'->>'role_id' = 'werewolf', 'Léa voit son rôle') from t;
select pg_temp.est((select count(*) from jsonb_path_query(public.lg_vue_joueur(code), '$.**.role_id')) = 1, 'un seul rôle attribué dans la vue de Léa') from t;
select pg_temp.est(not (public.lg_vue_joueur(code)->'joueurs')::text ~ 'role|camp|instance', 'la liste des joueurs ne contient aucun rôle') from t;
select pg_temp.refuse(format('select public.lg_vue_meneur(%L)', partie), 'partie_introuvable', 'vue du meneur interdite à un joueur') from t;
select pg_temp.refuse(format('select public.lg_publier_etat(%L, %L, 1, null, null)', partie, 'day'), 'partie_introuvable', 'état du jeu réservé au meneur') from t;
select pg_temp.refuse('select * from public.lg_attributions', 'permission denied', 'table des rôles illisible');
select pg_temp.refuse('select * from public.lg_joueurs', 'permission denied', 'table des joueurs illisible');
select pg_temp.refuse('insert into public.lg_meneurs values (auth.uid())', 'permission denied', 'un joueur ne peut pas se déclarer meneur');
select pg_temp.refuse(format('select public.lg_ma_partie(%L)', partie), 'permission denied', 'fonction interne inaccessible') from t;
select pg_temp.refuse(format('select public.lg_signaler(%L)', partie), 'permission denied', 'signal inaccessible') from t;
-- direct : membre oui, étranger non, message vide
select set_config('realtime.topic', 'partie:' || partie, false) from t;
select pg_temp.est((select count(*) > 0 and bool_and(payload = '{}') from realtime.messages), 'Léa reçoit les signaux, sans contenu');
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select pg_temp.est((select count(*) = 0 from realtime.messages), 'un étranger ne reçoit pas les signaux');
select pg_temp.est(public.lg_vue_joueur(code)->'moi' = 'null' and not public.lg_vue_joueur(code) ? 'joueurs', 'un étranger ne voit ni joueurs ni rôle') from t;
-- état du jeu
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.lg_publier_etat(partie, 'day', 2, '["seer"]', '{"villager":"werewolf"}') from t;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.est((public.lg_vue_joueur(code)->'moi'->>'vivant')::boolean = false and public.lg_vue_joueur(code)->>'phase' = 'day', 'Tom apprend sa mort') from t;
select pg_temp.est(jsonb_path_query_array(public.lg_vue_joueur(code), '$.joueurs[*] ? (exists(@.role_id))') = '[{"prenom":"Tom","vivant":false,"role_id":"seer"}]', 'seul le rôle du mort est montré') from t;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select public.lg_publier_etat(partie, 'night', 2, null, null) from t;
select pg_temp.est(public.lg_ouvrir_inscription(partie, '["werewolf"]')->>'statut' = 'inscription', 'partie suivante') from t;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.est(public.lg_vue_joueur(code)->'moi'->>'role_id' is null and (public.lg_vue_joueur(code)->'moi'->>'vivant')::boolean, 'les inscrits restent, sans ancien rôle') from t;
reset role; set role anon;
select pg_temp.refuse(format('select public.lg_vue_joueur(%L)', 'ABCDE'), 'permission denied', 'sans identité, aucun accès');
reset role;
\echo TOUT EST BON
