# Suivi de Bac Studio

| Priorité | Module                          | Dépendances                                     | Critères d’acceptation                                                             |
| -------- | ------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------- |
| 1        | Fondations et bibliothèque      | React, TypeScript, IndexedDB                    | Bibliothèque vide, quatre objets d’étude, création et recherche après rechargement |
| 2        | Lectures linéaires et citations | Bibliothèque, relations                         | Extrait numéroté, mouvements, tableau éditable, liens et vérification de source    |
| 3        | Révisions                       | Fiches, historique local                        | Exercice lié, correction, échéance persistante, statistiques réelles               |
| 4        | Comptes et synchronisation      | Supabase Auth, Postgres, RLS                    | Isolation de deux comptes, reprise hors ligne, conflit explicite                   |
| 5        | Écrit et oral                   | Fiches, paramètres d’épreuve                    | Composition sauvegardée, chronomètres configurables, audio local                   |
| 6        | Import et sauvegardes           | PDF.js, IndexedDB                               | Aperçu et validation avant import, sauvegarde vérifiée                             |
| 7        | Graphes, modèles avancés, IA    | Relations, fournisseur admissible si disponible | Fonctionnalités validées ou limites explicites                                     |

Décisions initiales. L’application s’installe dans un sous-répertoire du workspace vide. React et TypeScript strict structurent l’interface. IndexedDB conserve les données localement et Supabase est prévu pour les comptes et la synchronisation. Les quatre objets d’étude sont structurels. Aucun contenu n’est créé à la place de l’élève.

Risques à vérifier. Disponibilité du réseau pour installer les paquets, absence de projet distant dédié, compatibilité du stockage et du microphone sur Safari, quotas gratuits, conditions de traitement des données des mineurs et règles de la session d’examen.

Chaque étape doit être documentée avec les vérifications effectuées et les limitations constatées.

## Bilan de cette version

- Les huit phases disposent d’un périmètre utilisable dans le dépôt, avec IA et reconnaissance vocale avancée désactivées. Les fonctionnalités et écarts par phase figurent dans [ROADMAP.md](ROADMAP.md).
- Les règles d’isolation PostgreSQL, les écritures concurrentes, l’idempotence, la restauration et les algorithmes de révision sont vérifiés par les tests automatisés. Les parcours navigateur utilisent un espace de test séparé.
- Le stockage de cours structuré fonctionne localement. Un projet Supabase dédié est nécessaire pour activer les comptes et synchroniser plusieurs appareils. Les pièces jointes et l’audio restent locaux par défaut.
- Le prochain contrôle de recette porte sur les comptes réels dans un projet dédié, le SMTP et le microphone sur un téléphone physique.
