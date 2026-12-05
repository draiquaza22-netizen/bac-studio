# Hors connexion et synchronisation

## Travail dans le navigateur

La première visite en ligne charge l’interface et installe un service worker dans la version de production. Il conserve les ressources statiques et la page de démarrage. Sur un appareil déjà utilisé, les fiches, les paramètres, les séances et les brouillons sont lus dans IndexedDB. La recherche et les révisions exploitent cette même copie. Le mode local fonctionne sans compte. Les espaces anonymes locaux et les comptes sont distincts.

Les éditions sont enregistrées dans la base du navigateur avant tout transfert. Tant que le navigateur conserve ces données, on peut rouvrir les fiches, poursuivre une révision et enregistrer des modifications hors ligne. Au démarrage, l’identité du dernier compte reconnu permet de retrouver son espace local si le navigateur n’a pas de réseau. Elle n’authentifie aucune requête distante. L’installation de l’interface hors ligne est testée sur le build de production, car le serveur de développement ne génère pas le service worker.

## Reprise des échanges

Une fois connecté à un projet Supabase préparé, le navigateur tente un échange après une modification locale, au retour du réseau et à intervalle régulier pendant l’utilisation. Il envoie chaque fiche modifiée avec sa version connue et un identifiant d’opération. Une réponse perdue conserve le même identifiant pour la prochaine tentative. Le serveur enregistre la version et l’accusé de réception dans une seule transaction. Les modifications suivantes restent en attente jusqu’à leur propre envoi.

La lecture des nouveautés utilise la séquence de changement du compte. Les modifications distantes arrivent par lots. Le curseur et les fiches importées sont enregistrés ensemble dans IndexedDB. Les écritures dans une même fiche depuis plusieurs onglets partagent l’opération durable du navigateur. Les navigateurs compatibles sérialisent aussi leurs synchronisations avec Web Locks.

La barre de navigation affiche l’état de l’espace courant. Un échec garde les modifications sur l’appareil. Les liens sources et le contenu du cours peuvent arriver à des moments différents lorsque les fiches liées ont plusieurs modifications en attente.

## Conflits et historique

Quand la version distante diffère de la version prévue, une fusion à trois entrées compare la dernière version commune, le contenu local et le contenu distant. Les modifications indépendantes se combinent. Les modifications concurrentes d’un même champ ou d’une liste ordonnée s’affichent dans **Paramètres**. Les suppressions concurrentes avec une modification du contenu exigent un choix. Le panneau permet de comparer les versions, d’en choisir une ou d’ajuster la proposition de fusion au format JSON.

La corbeille propage une suppression logique. Un historique tournant garde jusqu’à huit états locaux antérieurs par fiche modifiée. Les changements rapides sont regroupés. Les anciennes versions restent locales et ne font pas partie de la sauvegarde manuelle. L’export conserve l’état courant des fiches, la corbeille et les fichiers disponibles.

## Limites des vérifications

Les tests simulent le retour du réseau, la perte d’une réponse après écriture, la fusion et la résolution de conflit. Ils utilisent IndexedDB simulée et un transport distant contrôlé. La migration est éprouvée avec PostgreSQL local via PGlite. Un essai complet avec deux appareils physiques, un projet hébergé et deux comptes reste nécessaire.

Seules les données structurées sont transférées automatiquement. Les PDF et photos d’origine, les enregistrements et les anciennes versions locales restent sur l’appareil qui les détient. Si le navigateur efface le site, ces éléments sont à récupérer depuis une sauvegarde disponible. Voir le [guide de sauvegarde](SAUVEGARDES.md).
