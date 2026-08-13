-- Traductions des vœux (Sprint 9.1).
--
-- Le texte original reste la source de vérité : `text` n'est jamais modifié.
-- Les colonnes ci-dessous ne portent que des données dérivées, produites une
-- seule fois à l'envoi et servant uniquement à la compréhension.
--
-- À appliquer depuis l'éditeur SQL de Supabase. Aucun droit d'écriture
-- supplémentaire n'est accordé au rôle anonyme : les traductions sont écrites
-- dans le même INSERT que le vœu.

alter table public.wishes
  add column if not exists source_lang text,
  add column if not exists translation_fr text,
  add column if not exists translation_en text,
  add column if not exists translation_status text;

-- Codes de langue courts et majuscules ("FR", "JA", "PT-BR"…).
alter table public.wishes
  drop constraint if exists wishes_source_lang_check;
alter table public.wishes
  add constraint wishes_source_lang_check
  check (source_lang is null or source_lang ~ '^[A-Z]{2}(-[A-Z]{2})?$');

alter table public.wishes
  drop constraint if exists wishes_translation_status_check;
alter table public.wishes
  add constraint wishes_translation_status_check
  check (
    translation_status is null
    or translation_status in ('done', 'not_needed', 'failed')
  );

-- Les traductions ne dépassent pas la longueur d'un vœu de façon déraisonnable.
alter table public.wishes
  drop constraint if exists wishes_translation_length_check;
alter table public.wishes
  add constraint wishes_translation_length_check
  check (
    (translation_fr is null or char_length(translation_fr) <= 400)
    and (translation_en is null or char_length(translation_en) <= 400)
  );
