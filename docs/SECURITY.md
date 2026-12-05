# Sécurité et confidentialité

## Comptes

Supabase Auth gère les adresses de connexion, mots de passe et jetons. La confirmation d’adresse et la réinitialisation nécessitent un service e-mail configuré. Le nom affiché reste facultatif. Bac Studio ne collecte ni téléphone, ni adresse physique, ni position.

Le frontend utilise uniquement l’URL du projet et sa clé publiable. Le build refuse une valeur d’un autre type. Les secrets Supabase et les éventuels secrets de services externes restent côté serveur. Les paramètres d’hébergement livrés interdisent notamment l’intégration en iframe, limitent les origines de connexion et restreignent l’accès au microphone au site.

## Accès aux fiches

La politique de lecture sur `bac_records` compare le propriétaire à `auth.uid()`. Les rôles API ne disposent d’aucun droit d’écriture directe sur cette table. Les fonctions publiques d’écriture appellent des procédures dans un schéma non exposé. Ces procédures contrôlent l’identité à partir de la requête authentifiée et refusent les opérations qui ciblent un autre propriétaire. Les clés étrangères composées du propriétaire et de l’identifiant empêchent les relations entre espaces.

Les procédures vérifient également la version attendue, les types, la taille et les liens de la fiche. Une opération inconnue ou une erreur de validation ne supprime pas le travail local. La vérification PostgreSQL locale couvre l’accès anonyme, l’isolement de deux comptes, les écritures directes, les liens, l’idempotence et la suppression en cascade. Le projet distant doit encore faire l’objet de vérifications avec deux vrais comptes.

## Fichiers et stockage local

L’import de PDF contrôle le format et la taille, extrait le texte dans le navigateur et demande une validation. Les fichiers d’origine et les enregistrements audio restent dans le navigateur. Les fiches synchronisées peuvent contenir le texte extrait et les métadonnées des documents. Le microphone demande l’autorisation du navigateur.

IndexedDB isole les espaces au niveau de l’application. Les données restent accessibles à un appareil ou à un profil navigateur compromis. Sur un appareil partagé, se déconnecter ferme l’accès à l’espace dans l’interface. Les données hors ligne peuvent rester sur le profil navigateur jusqu’à effacement des données du site. Les sauvegardes téléchargées contiennent des données lisibles et sont à conserver dans un emplacement personnel.

## Suppression de compte

Lorsque l’option est déployée, `delete-account` exige le jeton de l’utilisateur, puis vérifie son mot de passe auprès de Supabase Auth. L’identité de la cible provient du jeton vérifié, sans champ de cible transmis par le client. Le secret d’administration est utilisé uniquement dans la fonction. La suppression distante entraîne celle des fiches structurées et l’application demande l’effacement du cache de ce compte sur l’appareil courant.

Les données déjà exportées ou copiées dans un autre profil navigateur se gèrent sur l’appareil qui les détient. La fonction est fournie avec le code et son déploiement doit être vérifié avant d’afficher l’action dans l’interface.

## Services externes

Bac Studio n’utilise ni publicité ni suivi publicitaire. L’IA externe est désactivée. Le déploiement public doit configurer le service e-mail et publier les informations de confidentialité adaptées aux utilisateurs mineurs et aux services réellement utilisés. Voir les [paramètres de déploiement](DEPLOYMENT.md) et la [documentation Supabase sur la sécurité niveau ligne](https://supabase.com/docs/guides/database/postgres/row-level-security).
