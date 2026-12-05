# Sauvegarder et restaurer mon espace

Les fiches sont conservées dans le navigateur. Lorsque la synchronisation est configurée et que tu te connectes, les données structurées du compte sont également synchronisées. Les fichiers d’origine et enregistrements restent sur l’appareil qui les a conservés. Une sauvegarde de l’application est utile avant un changement d’appareil, une restauration, un nettoyage de navigateur ou la suppression d’un compte.

## Créer une sauvegarde

1. Ouvre **Sauvegardes** depuis les paramètres. Termine les modifications en cours.
2. Choisis **Sauvegarde complète · JSON** pour emporter les données structurées et les fichiers disponibles sur cet appareil. L’option **Données seules · JSON** crée un fichier plus léger, sans les pièces jointes. Si la sauvegarde complète dépasse 100 Mo, choisis les données seules et conserve tes fichiers d’origine à part.
3. Vérifie que le téléchargement figure dans les téléchargements de ton navigateur. Sur l’iPhone, consulte **Fichiers → Téléchargements** ou l’emplacement que Safari te propose. Sur Windows, consulte le dossier **Téléchargements**.
4. Déplace la sauvegarde vers un emplacement privé auquel tu peux accéder depuis un autre appareil. Le fichier contient tes cours et peut inclure ta voix. Il utilise un contrôle d’intégrité et le contenu du JSON est lisible.

Le CSV des citations facilite le tri dans un tableur. Le Markdown permet de relire la bibliothèque sous forme de texte. Le CSV des sessions contient le journal du travail effectué. Pour restaurer Bac Studio, utilise l’un des deux exports JSON.

## Réimporter

1. Depuis l’espace qui doit recevoir les données, ouvre **Sauvegardes → Choisir une sauvegarde** et sélectionne le JSON.
2. Lis l’aperçu. Bac Studio vérifie la version et l’empreinte SHA‑256, puis compte les fiches et les fichiers qui portent un identifiant déjà présent.
3. Choisis **Fusionner** pour ajouter les éléments manquants et garder les doubles actifs actuels. Choisis **Remplacer** si tu veux retrouver la bibliothèque et les fichiers de la sauvegarde. Lis les nombres indiqués et coche la confirmation si tu choisis ce mode.
4. Lance la restauration et attends la confirmation. Bac Studio télécharge d’abord une copie datée des données précédentes. Vérifie qu’elle est bien présente dans les téléchargements.
5. Ouvre quelques fiches, compare les résultats de révision et relis un document importé si tu en avais inclus. Si tu utilises un compte connecté, laisse l’appareil synchroniser les modifications.

Si le fichier est illisible, incomplet ou d’une version incompatible, utilise une copie intacte créée par la même version de Bac Studio. Pour un transfert depuis un espace local vers un compte, effectue l’export dans l’espace local, puis restaure-le après connexion au compte voulu.
