-- WORA Tech : anti-spam du formulaire de devis, limité par expéditeur.
-- Avant : 30 demandes par heure pour TOUT le site, donc un robot pouvait bloquer les vrais clients.
-- Maintenant :
--   * 5 demandes par heure depuis une même connexion (empreinte de l'adresse IP) ;
--   * 3 demandes par 24 heures pour un même téléphone ou une même adresse e-mail ;
--   * 60 demandes par heure au total, comme plafond de sécurité.
-- L'adresse IP n'est jamais enregistrée en clair : seule une empreinte salée (SHA-256)
-- est gardée 24 heures dans une table à part, illisible avec la clé publique, puis effacée.

create table if not exists public.limites_envoi (
  empreinte text        not null,
  cree_le   timestamptz not null default now()
);
create index if not exists limites_envoi_empreinte_idx on public.limites_envoi (empreinte, cree_le);
alter table public.limites_envoi enable row level security;
revoke all on table public.limites_envoi from anon, authenticated;
comment on table public.limites_envoi is 'Empreintes d''IP (salées) des envois du formulaire, gardées 24 h pour limiter les abus.';

-- Sel secret pour les empreintes, généré dans la base et rangé dans le coffre.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'anti_spam_sel') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'anti_spam_sel');
  end if;
end $$;

create index if not exists demandes_devis_cree_le_idx on public.demandes_devis (cree_le);

create or replace function public.limiter_demandes_devis()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  entetes json := nullif(current_setting('request.headers', true), '')::json;
  ip      text := trim(split_part(coalesce(entetes->>'cf-connecting-ip', entetes->>'x-forwarded-for', entetes->>'x-real-ip', ''), ',', 1));
  sel     text;
  emp     text;
  tel     text := nullif(regexp_replace(coalesce(new.telephone, ''), '\D', '', 'g'), '');
  mail    text := nullif(lower(trim(coalesce(new.email, ''))), '');
begin
  -- 1. plafond global
  if (select count(*) from public.demandes_devis where cree_le > now() - interval '1 hour') >= 60 then
    raise exception 'Trop de demandes, réessayez plus tard.' using errcode = 'P0001';
  end if;

  -- 2. même téléphone ou même e-mail : 3 par 24 h
  if (tel is not null or mail is not null) and (
       select count(*) from public.demandes_devis d
       where d.cree_le > now() - interval '24 hours'
         and ((tel is not null and regexp_replace(coalesce(d.telephone, ''), '\D', '', 'g') = tel)
           or (mail is not null and lower(trim(coalesce(d.email, ''))) = mail))
     ) >= 3 then
    raise exception 'Trop de demandes, réessayez plus tard.' using errcode = 'P0001';
  end if;

  -- 3. même connexion : 5 par heure
  if ip <> '' then
    select decrypted_secret into sel from vault.decrypted_secrets where name = 'anti_spam_sel';
    emp := encode(extensions.digest(coalesce(sel, '') || ip, 'sha256'), 'hex');
    delete from public.limites_envoi where cree_le < now() - interval '24 hours';
    if (select count(*) from public.limites_envoi
        where empreinte = emp and cree_le > now() - interval '1 hour') >= 5 then
      raise exception 'Trop de demandes, réessayez plus tard.' using errcode = 'P0001';
    end if;
    insert into public.limites_envoi (empreinte) values (emp);
  end if;

  return new;
end $$;
revoke execute on function public.limiter_demandes_devis() from public, anon, authenticated;
