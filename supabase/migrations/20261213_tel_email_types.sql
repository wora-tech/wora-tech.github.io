-- WORA Tech : téléphone et e-mail séparés + nouveaux types de projet.
-- Compatible avec l'ancien formulaire (colonne contact toujours acceptée).

alter table public.demandes_devis
  add column telephone text check (telephone is null or char_length(telephone) between 6 and 30),
  add column email     text check (email is null or (char_length(email) <= 120 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'));

alter table public.demandes_devis alter column contact drop not null;
alter table public.demandes_devis drop constraint demandes_devis_contact_check;
alter table public.demandes_devis add constraint demandes_devis_contact_check
  check (contact is null or char_length(contact) between 5 and 120);
alter table public.demandes_devis add constraint demandes_devis_un_moyen_de_contact
  check (coalesce(telephone, email, contact) is not null);

alter table public.demandes_devis drop constraint demandes_devis_type_projet_check;
alter table public.demandes_devis add constraint demandes_devis_type_projet_check
  check (type_projet in (
    'Application Android','Logiciel Windows','Application web','Site vitrine',
    'ERP Dolibarr','Réseau ou sécurité','Support informatique ou maintenance',
    'Restauration de données','Je ne sais pas encore'));

grant insert (telephone, email) on table public.demandes_devis to anon;
