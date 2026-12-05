# Modèle de données

Le code partage le modèle TypeScript `StudioRecord` entre les fonctionnalités. Les objets d’étude sont quatre catégories structurelles. La bibliothèque, les historiques et les exercices commencent vides. Les contenus et leurs pièces jointes sont séparés.

## Enregistrements

| Champ                                 | Rôle                                                        |
| ------------------------------------- | ----------------------------------------------------------- |
| `id`                                  | UUID de la fiche dans un espace personnel                   |
| `kind`                                | Type de fiche parmi les valeurs de `KINDS`                  |
| `title`, `body`                       | Titre et contenu consultables par la recherche              |
| `objectId`                            | Objet d’étude facultatif                                    |
| `fields`                              | Champs métiers validés ou interprétés par chaque formulaire |
| `links`                               | UUID des fiches directement liées dans le même espace       |
| `createdAt`, `updatedAt`, `deletedAt` | Horodatages métier et suppression logique                   |

Les œuvres, auteurs, citations, lectures, calendriers, exercices, résultats, brouillons et préférences partagent ces métadonnées. Le champ `fields` est spécifique à chaque domaine. Les listes ordonnées d’une fiche, comme les mouvements et analyses qu’elle contient, font partie de sa version. Les relations directes réutilisent l’identifiant de la fiche source existante. Les champs métiers peuvent contenir des identifiants auxiliaires. Les relations contrôlées par clés étrangères sont celles déclarées dans `links`.

Le modèle courant conserve les valeurs métiers dans un document JSONB versionné. Ajouter une matière ou normaliser progressivement un domaine demandera une migration explicite. Le schéma actuel contient quatre objets de français et l’année scolaire dans les préférences de l’espace.

## PostgreSQL

| Objet                            | Usage                                                                            |
| -------------------------------- | -------------------------------------------------------------------------------- |
| `auth.users`                     | Compte géré par Supabase Auth                                                    |
| `public.bac_records`             | Version courante du document, numéro de version et séquence de changement        |
| `bac_private.record_identity`    | Identités de fiches, y compris les cibles réservées avant publication hors ligne |
| `bac_private.record_links`       | Relations avec clés étrangères composites `(user_id, id)`                        |
| `bac_private.applied_operations` | Accusés de réception des écritures idempotentes                                  |
| `bac_private.change_seq`         | Séquence ordonnant les changements à télécharger                                 |

Deux espaces peuvent utiliser le même UUID de fiche. La clé primaire composée du propriétaire et de l’UUID distingue les lignes. Cette propriété permet aussi d’utiliser le même identifiant stable pour les paramètres de chaque espace. Une relation ne peut joindre que des identités du même compte. Une suppression de compte supprime ses identités et, en cascade, ses fiches, liens et opérations.

Les écritures passent par les RPC `bac_reserve_record_ids` et `bac_apply_record`. La réservation permet de synchroniser deux fiches liées entre elles lorsqu’elles ont été créées sur un appareil hors ligne. La procédure d’écriture vérifie l’utilisateur courant, le format de la fiche, le numéro de version et l’opération. L’index `(user_id, change_seq)` sert aux lectures incrémentales.

## IndexedDB

La base `bac-studio` utilise Dexie. La table `rows` contient le document visible, la dernière version distante intégrée, l’opération en cours, les conflits éventuels et un historique local limité. `files` conserve les fichiers par propriétaire et par UUID. `cursors` conserve le point de reprise distant par compte. L’espace sans compte utilise un propriétaire local distinct.

Les fichiers PDF, les photos et les enregistrements restent dans IndexedDB sur l’appareil qui les détient. Leurs fiches et le texte extrait peuvent être synchronisés avec les autres enregistrements structurés. La sauvegarde manuelle emporte les fichiers présents sur l’appareil.

Voir la [migration](../supabase/migrations/20261204144900_bac_studio_sync.sql) et la [vérification PostgreSQL](../src/data/schema.test.ts).
