# Architecture de Bac Studio

Vite produit une application statique monopage. React Router charge les modules en différé. Le design global fournit la navigation, la palette, les thèmes et l’agrandissement du texte. Chaque domaine conserve ses vues et sa logique dans `src/features`. Le modèle commun est dans `src/model.ts`.

Le contexte React relit IndexedDB après les mutations. Les écritures passent par le dépôt transactionnel de `src/data`. Une fiche conserve un identifiant UUID, un type, du texte, des champs spécialisés et des relations vers les identifiants des fiches du même espace. Le détail du modèle et la stratégie de passage à un schéma plus spécialisé sont décrits dans [DATABASE.md](DATABASE.md).

La logique des révisions dérive les exercices simples des données saisies et reconstruit les états à partir des réponses persistantes. Les exercices personnalisés, simulations, paramètres, records d’import et sauvegardes utilisent le même espace de données.

L’application fonctionne en mode local sur une origine de navigateur. Avec le projet Supabase configuré, Auth gère les sessions et PostgreSQL enregistre les fiches structurées par utilisateur. La file locale reste utilisable lorsque le réseau est indisponible. Un Service Worker de production met en cache les ressources de l’interface et garde les appels de compte hors du cache.

PDF.js est chargé depuis l’import et traite le texte dans un worker. Les fichiers audio, les PDF et les images importés sont conservés dans le navigateur. Les requêtes d’IA externe sont désactivées. Les actions manuelles et déterministes restent accessibles.
