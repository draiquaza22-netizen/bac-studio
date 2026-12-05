# Bac Studio

Application locale et hors connexion pour préparer le bac de français. Le premier lancement ouvre une bibliothèque personnelle vide organisée par objets d’étude. Les œuvres, lectures, citations et autres fiches alimentent les révisions, les exercices et l’historique.

## Démarrer

Node.js 24 LTS et npm sont utilisés dans l’environnement de développement.

```sh
npm ci
npm run dev
```

Ouvrez l’adresse HTTP indiquée par Vite. Les fiches sont stockées dans IndexedDB sur l’origine utilisée. Pour tester une première visite suivie d’une utilisation hors connexion, testez la version de production.

```sh
npm run build
npm run preview
```

## En ligne

Sans configuration, l’application fonctionne en mode local. Pour les comptes et la synchronisation, configurez le projet Supabase avec la migration SQL et les variables publiables de `.env.example`. Les fichiers importés et les audios restent locaux. Configurez la livraison des e-mails avant d’ouvrir les inscriptions à d’autres personnes. Le [guide débutant](docs/DEPLOYMENT.md) couvre Cloudflare Pages, Supabase et les vérifications avant mise en ligne.

## Documentation

- [Suivi](docs/SUIVI.md) et [état des fonctionnalités](docs/ROADMAP.md)
- [Prise en main](docs/UTILISATION.md) et [sauvegarde](docs/SAUVEGARDES.md)
- [Cadre officiel du bac](docs/PEDAGOGIE.md) et [algorithmes de révision](docs/REVISIONS.md)
- [Architecture](docs/ARCHITECTURE.md), [données](docs/DATABASE.md), [sécurité](docs/SECURITY.md) et [synchronisation](docs/OFFLINE_SYNC.md)
- [Fournisseurs IA et conditions d’activation](docs/AI.md)
- [Tests et limites de vérification](docs/TESTING.md)
