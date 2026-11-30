-- WORA Tech : table des demandes de devis envoyées depuis le site.
-- Le site (clé publique « anon ») peut seulement AJOUTER une demande.
-- Il ne peut ni lire, ni modifier, ni supprimer quoi que ce soit.

create extension if not exists pg_net with schema extensions;

create table public.demandes_devis (
  id            uuid primary key default gen_random_uuid(),
  cree_le       timestamptz not null default now(),
  nom           text not null check (char_length(nom) between 2 and 80),
  contact       text not null check (char_length(contact) between 5 and 120),
  type_projet   text not null check (type_projet in (
                  'Application Android','Logiciel Windows','Application web',
                  'ERP Dolibarr','Réseau ou sécurité','Je ne sais pas encore')),
  besoin        text not null check (char_length(besoin) between 15 and 1500),
  consentement  boolean not null check (consentement),
  page          text check (char_length(page) <= 200),
  statut        text not null default 'nouvelle'
                  check (statut in ('nouvelle','en_cours','devis_envoye','classee')),
  notifie_le    timestamptz
);
comment on table public.demandes_devis is 'Demandes de devis du site wora-tech.github.io (conservées 3 ans max).';

alter table public.demandes_devis enable row level security;

-- Droits : le public n'a accès qu'à l'ajout, et seulement sur les champs du formulaire.
revoke all on table public.demandes_devis from anon, authenticated;
grant insert (nom, contact, type_projet, besoin, consentement, page)
  on table public.demandes_devis to anon;

create policy "site_ajoute_une_demande"
  on public.demandes_devis for insert to anon
  with check (consentement and statut = 'nouvelle' and notifie_le is null);
-- Aucune politique select/update/delete : personne ne lit la table avec la clé publique.

-- Anti-abus : au plus 30 demandes par heure au total.
create or replace function public.limiter_demandes_devis()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.demandes_devis
      where cree_le > now() - interval '1 hour') >= 30 then
    raise exception 'Trop de demandes, réessayez plus tard.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.limiter_demandes_devis() from public, anon, authenticated;

create trigger avant_ajout_demande
  before insert on public.demandes_devis
  for each row execute function public.limiter_demandes_devis();

-- Notification : après chaque ajout, on appelle la fonction « notifier-devis »
-- qui envoie l'e-mail. Le secret partagé est rangé dans le coffre (Vault).
create or replace function public.notifier_demande_devis()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  url    text := (select decrypted_secret from vault.decrypted_secrets where name = 'notifier_devis_url');
  secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'notifier_devis_secret');
begin
  if url is not null and secret is not null then
    perform net.http_post(
      url     := url,
      body    := jsonb_build_object('id', new.id),
      headers := jsonb_build_object('Content-Type','application/json','x-wora-secret', secret)
    );
  end if;
  return new;
end $$;
revoke execute on function public.notifier_demande_devis() from public, anon, authenticated;

create trigger apres_ajout_demande
  after insert on public.demandes_devis
  for each row execute function public.notifier_demande_devis();

-- Secrets du coffre (le secret partagé est généré au hasard dans la base, jamais écrit ici).
select vault.create_secret('https://brylghywkkoyiwchwnhp.supabase.co/functions/v1/notifier-devis', 'notifier_devis_url');
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'notifier_devis_secret');

create or replace function public.verifier_secret_notification(s text)
returns boolean language sql security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets
                 where name = 'notifier_devis_secret' and decrypted_secret = s);
$$;
revoke execute on function public.verifier_secret_notification(text) from public, anon, authenticated;
grant execute on function public.verifier_secret_notification(text) to service_role;
