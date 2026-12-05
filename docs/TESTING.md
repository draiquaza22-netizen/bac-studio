# Tests

`npm test` lance les suites Vitest. Elles couvrent l’algorithme de révision, le stockage, les conflits, la répétition des opérations, la simulation orale et les formats d’import et de sauvegarde. La migration SQL est exécutée avec PGlite pour contrôler les droits, notamment l’isolation de deux utilisateurs et des relations.

`npm run test:e2e` construit l’application et la sert localement pour les scénarios Playwright. Installez Chromium avec `npx playwright install chromium` si nécessaire. Sur Linux, le fichier de configuration accepte Chromium déjà installé.

`npm run build` vérifie TypeScript strict puis produit le frontend statique et son Service Worker. `npm run lint` vérifie les sources. `npm run format:check` vérifie le formatage.

Pour valider un hébergement, configurez deux comptes de test sur un projet dédié. Vérifiez la réception du lien d’inscription et de récupération, la synchronisation d’une lecture éditée hors ligne, l’isolation des comptes et la suppression du compte. Les tests locaux n’exercent pas les courriels ni les quotas de votre hébergement. Sur appareils physiques, testez aussi la première visite, la reprise après déconnexion réseau, les permissions du microphone et la réécoute.

## Bilan du 4 décembre 2026

- Vitest. 41 tests réussis, dont les migrations PostgreSQL exécutées sous PGlite et la simulation de deux appareils. Les tests de migration couvrent le refus de lecture étrangère, les relations entre comptes ainsi que l’application et le rejeu d’une opération.
- Playwright. Dix scénarios avec Chromium vérifient la bibliothèque liée, la recherche, la révision et l’édition hors connexion, l’import et la restauration d’un PDF, les brouillons, les chronomètres, l’audio avec un microphone simulé, le calendrier, le graphe, la frise, la carte mentale, le mode sombre et la navigation mobile.
- Mise en page. Les modes complet et synthétique d’une lecture témoin ont produit chacun un PDF au format A4 dans Chromium.
- Compilation, lint et formatage réussis. L’audit npm des dépendances de production n’a relevé aucune vulnérabilité connue au moment du contrôle. Vite signale la taille de deux fichiers JavaScript générés et un avertissement relatif à une directive dans une dépendance.
- Recette à compléter sur la configuration réelle. Supabase Auth et SMTP, synchronisation entre deux comptes hébergés, suppression d’un compte et compatibilité audio sur un iPhone physique.
