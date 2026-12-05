# Déployer Bac Studio

Ce guide décrit la mise en ligne du dépôt. Choisis les offres gratuites de chaque fournisseur et garde la facturation à l’usage désactivée. Si une étape propose une carte bancaire, une offre payante ou l’activation d’options facturables, quitte ce parcours et vérifie l’offre sélectionnée. L’adresse gratuite en `pages.dev` suffit pour le site.

Le compte administrateur des fournisseurs héberge l’application. Les élèves ouvriront ensuite un compte Bac Studio avec leur adresse électronique depuis l’URL du site. GitHub fixe un minimum de 13 ans et demande de respecter l’âge légal local. Supabase et Cloudflare imposent des conditions à la personne qui accepte leur contrat. Supabase ne destine pas ses services aux moins de 13 ans et la politique de Cloudflare précise que ses propres sites et services ne ciblent pas les moins de 18 ans. Si tu es mineur, confie l’administration de l’hébergement à un adulte autorisé, par exemple un parent. [Conditions GitHub](https://docs.github.com/fr/site-policy/github-terms/github-terms-of-service) · [Conditions Supabase](https://supabase.com/terms) · [Politique Supabase](https://supabase.com/privacy) · [Conditions Cloudflare](https://www.cloudflare.com/terms/) · [Politique Cloudflare](https://www.cloudflare.com/privacypolicy/)

## 1. Créer le dépôt GitHub

Ouvre GitHub, choisis **New repository**, saisis `bac-studio` et crée un dépôt **Private** vide. Sur Windows, ouvre Git Bash dans le dossier décompressé qui contient `package.json`. Si tu pars du ZIP, initialise d’abord Git avec `git init -b main`. Pour ton premier commit, configure une identité locale avec `git config --local user.name "TonPseudo"` et `git config --local user.email "TonAdresseGitHub"`. L’adresse privée en `@users.noreply.github.com` est disponible dans les réglages de messagerie de ton compte GitHub. Exécute ensuite les commandes suivantes en remplaçant `COMPTE` par le nom du compte qui détient le dépôt.

```sh
git status
git add .
git commit -m "Initialiser Bac Studio"
git branch -M main
git remote add origin https://github.com/COMPTE/bac-studio.git
git push -u origin main
```

Avant l’envoi, vérifie que le statut Git ne contient aucune sauvegarde de cours, fichier `.env.local` ou clé privée. La configuration destinée aux autres développeurs figure dans `.env.example`. [GitHub, ajout d’un dépôt local](https://docs.github.com/fr/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)

## 2. Créer un projet Supabase gratuit

Dans le tableau de bord Supabase, choisis **New project** dans une organisation au plan **Free**. Nomme le projet, crée un mot de passe de base de données unique et conserve-le dans un gestionnaire de mots de passe. Sélectionne une région européenne disponible. Dans **Project Settings → API Keys**, relève la clé **Publishable**. L’adresse de l’API du projet ressemble à `https://REFERENCE.supabase.co`.

Les deux valeurs à fournir au frontend sont `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY`. Toute valeur `VITE_*` finit dans le code JavaScript public. Les clés `service_role`, les clés secrètes et les mots de passe de base ou de messagerie sont réservés au serveur. [Clés API Supabase](https://supabase.com/docs/guides/api/api-keys) · [Régions Supabase](https://supabase.com/docs/guides/platform/regions)

## 3. Appliquer les migrations SQL

Dans **SQL Editor**, crée une requête avec **New query**, colle le contenu du premier fichier `.sql` de `supabase/migrations/`, puis clique sur **Run**. Fais de même pour les fichiers suivants dans l’ordre de leur préfixe. Cette procédure vise un projet vierge. Pour les évolutions, utilise la CLI Supabase à partir d’un historique cohérent, ou tiens un registre des fichiers appliqués manuellement. Évite de rejouer une migration déjà appliquée.

Dans **Table Editor**, vérifie l’activation de RLS sur les tables exposées. Avant d’accepter d’autres comptes, applique les tests de sécurité livrés et vérifie l’isolation avec deux utilisateurs distincts, depuis deux profils de navigateur. [Migrations Supabase](https://supabase.com/docs/guides/deployment/database-migrations) · [RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security)

## 4. Connecter Cloudflare Pages et publier le frontend

Dans Cloudflare, ouvre **Workers & Pages → Create application → Pages → Import an existing Git repository**. Connecte GitHub et limite l’accès au dépôt Bac Studio. Sélectionne la branche `main`.

| Champ                                    | Valeur                                        |
| ---------------------------------------- | --------------------------------------------- |
| Répertoire racine                        | Racine du dépôt, si `package.json` s’y trouve |
| Préréglage                               | React (Vite)                                  |
| Commande de build                        | `npm run build`                               |
| Dossier de sortie                        | `dist`                                        |
| Variable `NODE_VERSION`                  | `24`                                          |
| Variable `VITE_SUPABASE_URL`             | URL du projet Supabase                        |
| Variable `VITE_SUPABASE_PUBLISHABLE_KEY` | Clé publiable du projet                       |

Cloudflare Pages utilise automatiquement la page d’accueil pour les routes de l’application telles que `/connexion`. La configuration fournie conserve ce comportement. [Routage Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/serving-pages/)

Lance **Save and Deploy** puis copie l’URL HTTPS affichée dans le détail du déploiement. Les variables publiques doivent être définies avant le build qui les utilisera. Si tu modifies une variable, relance le déploiement. Les aperçus de branches utilisent une configuration séparée. Réserve les vraies données à l’URL de production. [Cloudflare, déploiement Pages depuis Git](https://developers.cloudflare.com/pages/get-started/git-integration/) · [Cloudflare, environnement de build](https://developers.cloudflare.com/pages/configuration/build-image/)

## 5. Configurer l’authentification

Dans Supabase, ouvre **Authentication → URL Configuration**. Renseigne l’URL HTTPS exacte de Bac Studio dans **Site URL**, puis ajoute la route de confirmation et de récupération, par exemple `https://NOM.pages.dev/connexion`, aux **Redirect URLs**. Pour tester ces liens en développement, ajoute aussi l’adresse exacte de Vite avec la route `/connexion`, par exemple `http://localhost:5173/connexion`. En production, limite la liste aux URL connues. Dans **Authentication → Providers → Email**, active le fournisseur e-mail, les inscriptions et la confirmation de l’adresse. [URL de redirection Supabase](https://supabase.com/docs/guides/auth/redirect-urls)

Le SMTP intégré à Supabase envoie uniquement aux adresses de l’équipe du projet, avec deux messages par heure. Pour que tes amis puissent confirmer leur adresse et réinitialiser leur mot de passe, il faut un **SMTP personnalisé** ou un **Send Email Hook** opérationnel. L’accès au tableau de bord de l’hébergeur reste réservé à l’équipe qui administre Bac Studio. [SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp)

Pour un petit groupe, le guide Supabase décrit une possibilité sans domaine acheté avec une adresse Google dédiée et admissible, gérée par l’administrateur. Configure-la seulement si le compte permet les mots de passe d’application après activation de la validation en deux étapes. Dans **Authentication → SMTP Settings**, active le SMTP personnalisé, fournis l’adresse d’envoi dédiée, `smtp.gmail.com`, le port `465`, le nom d’utilisateur égal à l’adresse d’envoi et le mot de passe d’application. Le port `587` est également documenté par Supabase. Conserve une limite de débit basse et vérifie la réception sur une adresse extérieure à l’organisation. Si cette boîte est inéligible ou ne délivre pas correctement les messages, utilise un autre SMTP gratuit contrôlé par l’administrateur après vérification de ses limites et de son traitement des données. [Supabase, configuration SMTP Google](https://supabase.com/kb/troubleshooting/using-google-smtp-with-supabase-custom-smtp-ZZzU4Y) · [Google, mots de passe d’application](https://support.google.com/accounts/answer/185833?hl=fr) · [Limites d’envoi Gmail](https://support.google.com/mail/answer/22839?hl=fr)

## 6. Configurer le serveur et vérifier les quotas

Les migrations déploient les fonctions PostgreSQL utilisées pour la synchronisation. La suppression du compte utilise aussi une fonction Edge. Après avoir installé la CLI Supabase, ouvre un terminal dans le projet et exécute ces commandes en remplaçant `REFERENCE` par l’identifiant du projet.

```sh
npx supabase login
npx supabase functions deploy delete-account --project-ref REFERENCE --no-verify-jwt
```

Le drapeau désactive la validation JWT historique de la passerelle. La fonction appelle Supabase Auth pour vérifier le jeton et redemande le mot de passe avant de supprimer le compte authentifié. Supabase injecte les variables serveur dont cette fonction dépend. Une fois la fonction déployée, définis la variable publique `VITE_SUPABASE_ACCOUNT_DELETION=true` dans le projet Pages et relance le déploiement. Depuis les paramètres d’un compte d’essai, vérifie que le compte supprimé ne peut plus se connecter. Les options d’IA restent désactivées. Lis le [dossier IA](AI.md) avant de choisir un futur fournisseur. [Déploiement Supabase Edge Functions](https://supabase.com/docs/guides/functions/deploy) · [Authentification des fonctions](https://supabase.com/docs/guides/functions/auth) · [Secrets des fonctions](https://supabase.com/docs/guides/functions/secrets)

| Offre gratuite        | Seuils vérifiés le 4 décembre 2026                                                                                                                                                                                                                                                                                                               | Où surveiller                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Cloudflare Pages Free | 500 builds par mois et 25 Mio au maximum par fichier publié.                                                                                                                                                                                                                                                                                     | **Workers & Pages → projet → Deployments**. [Limites Pages](https://developers.cloudflare.com/pages/platform/limits/)                      |
| Supabase Free         | 2 projets actifs, 500 Mo de base par projet, 1 Go de stockage de fichiers, 5 Go de trafic sortant et 5 Go de trafic mis en cache, 50 000 utilisateurs actifs mensuels et 500 000 invocations Edge incluses. Une semaine d’inactivité peut suspendre le projet. Les sauvegardes automatiques de base gérées par Supabase sont exclues de ce plan. | **Organization → Usage**, état de chaque projet et métriques Auth. [Tarifs Supabase](https://supabase.com/pricing)                         |
| SMTP personnalisé     | Limites d’envoi et disponibilité propres au fournisseur. Les réglages de débit de Supabase s’ajoutent à ceux du fournisseur.                                                                                                                                                                                                                     | **Authentication → Rate Limits**, journaux Auth et tableau de bord SMTP. [Limites Auth](https://supabase.com/docs/guides/auth/rate-limits) |

Avant d’ouvrir l’inscription aux élèves, publie une notice claire sur le responsable du service, les données collectées, leur durée de conservation, l’export, la suppression et les sous-traitants. En France, pour un traitement fondé sur le consentement, le seuil de consentement autonome d’un mineur pour ce type de service en ligne est de 15 ans. [CNIL, mineurs et consentement](https://www.cnil.fr/fr/recommandation-4-rechercher-le-consentement-dun-parent-pour-les-mineurs-de-moins-de-15-ans)

## 7. Tester l’accès, partager et mettre à jour

1. Sur le PC, ouvre l’URL HTTPS dans Edge, Chrome ou Firefox. Crée un compte d’essai, valide son adresse et ajoute une fiche de test. Vérifie aussi le parcours **Mot de passe oublié** avant de partager l’URL.
2. Sur l’iPhone, ouvre la même URL dans Safari et connecte-toi au même compte. Vérifie que la fiche apparaît. Réessaie après avoir chargé les pages en ligne puis activé le mode avion. Pour la simulation orale, autorise le microphone dans Safari lors de l’enregistrement.
3. Vérifie qu’un second compte voit une bibliothèque vide et que chaque élève reste propriétaire de son espace. Supprime les fiches et les comptes de test avant d’inviter d’autres personnes.
4. Partage uniquement l’URL `https://NOM.pages.dev` affichée par le déploiement. Chaque ami crée son propre compte depuis cette page.
5. Dans **Sauvegardes**, exporte régulièrement les données et garde le fichier dans un dossier privé. Pour inclure les documents et enregistrements présents sur un appareil, crée la sauvegarde complète depuis cet appareil. Le [guide de sauvegarde](SAUVEGARDES.md) explique la restauration.
6. Pour mettre à jour le site, lance les tests et le build, applique au besoin les nouvelles migrations, puis pousse les changements sur `main`. Cloudflare reconstruit le site. Vérifie de nouveau inscription, synchronisation et état hors connexion. Fais une sauvegarde avant toute migration de données.

Un aperçu de développement personnel peut servir à évaluer l’interface. Il ne constitue pas un hébergement de production pour plusieurs élèves.

## Mettre à jour un site Bac Studio déjà publié

Conserve le dépôt GitHub, le projet Cloudflare Pages, son adresse de production et le projet Supabase actuels. Pour la mise à jour des citations groupées, de la lecture mobile et du thème sombre, le frontend utilise les mêmes fiches et les mêmes identifiants. Aucune migration SQL ne doit être rejouée. Remplace les fichiers du projet local par ceux de la nouvelle archive en gardant le dossier `.git`, puis envoie la mise à jour sur la branche `main`.

```sh
git add .
git commit -m "Mettre à jour Bac Studio"
git push
```

Cloudflare Pages reconstruit le site. Vérifie le nouvel état du déploiement, puis reconnecte-toi au site à la même adresse avec ton compte habituel.

## Licences des dépendances

Les licences déclarées dans les manifestes des dépendances directes installées sont MIT pour React, React Router, Supabase JS, Tiptap, Recharts et Zod, Apache-2.0 pour Dexie et PDF.js, et ISC pour Lucide. Inter et Manrope sont sous SIL Open Font License 1.1. Les outils de développement directs sont sous MIT ou Apache-2.0. Les versions exactes figurent dans `package-lock.json`. Conserve les notices et les licences des dépendances redistribuées lors de chaque mise à jour.

Pour les polices Inter et Manrope, les mentions SIL Open Font License sont distribuées dans `licenses-polices.txt`.

Après le déploiement et la vérification de la fonction de suppression, définis `VITE_SUPABASE_ACCOUNT_DELETION=true` dans Cloudflare Pages et relance le build pour afficher la commande dans les paramètres. Laisse la variable à `false` si la fonction est indisponible.
