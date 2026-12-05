# Révisions et mémorisation

Bac Studio tire les questions des connaissances que l’élève a enregistrées. Une citation peut servir de référence pour une restitution exacte. Une analyse ou une question de grammaire peut fournir une question et un corrigé. Les réponses libres peuvent être comparées au cours, puis évaluées par l’élève.

## Sélection du coach

La priorité d’un exercice est une note de 0 à 100. Le moteur combine les composantes suivantes. Chacune varie de 0 à 1.

| Composante       | Poids initial | Données utilisées                                                          |
| ---------------- | ------------- | -------------------------------------------------------------------------- |
| Urgence          | 30 %          | Échéance par rapport à la date courante et stabilité de la mémorisation.   |
| Faiblesse        | 25 %          | Maîtrise estimée et diminuée avec le temps écoulé.                         |
| Erreurs          | 20 %          | Proportion d’échecs, série courante et ancienneté de la dernière révision. |
| Proximité du bac | 15 %          | Temps restant avant la date d’épreuve fournie au moteur.                   |
| Nouveauté        | 10 %          | Ancienneté de la connaissance, sur les 21 premiers jours.                  |

Le coach attribue une première priorité aux connaissances jamais évaluées. La sélection respecte le budget de 5 à 20 minutes en estimant la durée par exercice. Quand un exercice est ajouté à une session, le moteur réduit la priorité des exercices suivants partageant la même fiche source, le même objet d’étude ou le même format. Cette pondération favorise la diversité quand le contenu disponible le permet.

## Planification de la prochaine révision

L’algorithme utilise la stabilité comme intervalle avant la prochaine échéance. Il s’agit d’une méthode simple à quatre évaluations internes.

| Évaluation | Première révision | Après une révision précédente                                                             |
| ---------- | ----------------- | ----------------------------------------------------------------------------------------- |
| À revoir   | 6 heures          | Un quart de l’intervalle précédent, borné de 6 heures à 2 jours.                          |
| Difficile  | 1 jour            | 85 % de l’intervalle précédent, borné de 6 heures à 365 jours.                            |
| Bien       | 2 jours           | Croissance graduelle tenant compte de la difficulté et du délai passé depuis la révision. |
| Facile     | 4 jours           | Croissance graduelle avec un multiplicateur supérieur à « Bien ».                         |

Avec une aide, une réponse réussie donne moins d’indications sur la maîtrise et l’intervalle progresse moins. Une répétition immédiate évaluée « Bien » ou « Facile » garde l’intervalle précédent. La difficulté est ajustée à chaque réponse et bornée de 1 à 10. Quand les données sources ont changé, le moteur peut repartir avec un état de mémorisation frais selon la version associée à l’exercice. L’historique des réponses demeure disponible.

## Maîtrise et expérience

Le moteur part du score précédemment observé et le réduit à mesure que le temps hors révision augmente. Une réponse correcte, sans aide, après un délai ou sur un exercice plus difficile constitue un indice plus fort. La réussite répétée immédiatement rapporte moins d’expérience. Une connaissance jamais évaluée affiche « Non évalué ».

La maîtrise estime la restitution d’une connaissance. Elle diffère de la complétude, qui mesure le nombre de champs renseignés, et de la couverture, qui mesure la proportion de connaissances déjà révisées. Elle ne sert pas à prédire une note au baccalauréat.

Le barème de base attribue 10 XP pour une réussite sans aide et 15 XP pour une réussite à échéance ou après un échec. La même question ne redonne pas d’XP si elle a été révisée il y a moins d’environ cinq heures. Un bonus de 20 XP peut être accordé une fois par jour après une session avec deux exercices distincts rapportant de l’expérience. Les consultations de fiches ne donnent pas d’XP.
