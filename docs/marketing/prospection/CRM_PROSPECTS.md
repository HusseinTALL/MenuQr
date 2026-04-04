# CRM PROSPECTS - MenuQR Burkina Faso

## Structure Google Sheets Recommandée

### Onglet 1 : PROSPECTS

| Colonne | Description | Exemple |
|---------|-------------|---------|
| A - ID | Numéro unique | P001 |
| B - Date Contact | Date premier contact | 15/01/2026 |
| C - Restaurant | Nom établissement | Chez Tantie |
| D - Type | Maquis/Restaurant/Hôtel | Restaurant |
| E - Zone | Quartier/Zone | Ouaga 2000 |
| F - Contact | Nom du décideur | Mme Sawadogo |
| G - Téléphone | Numéro WhatsApp | +226 70 12 34 56 |
| H - Source | Comment trouvé | Terrain/Facebook/Parrainage |
| I - Statut | État actuel | Prospect/Démo planifiée/En essai/Client/Perdu |
| J - Prochaine Action | Action à faire | Relancer le 20/01 |
| K - Date Relance | Quand relancer | 20/01/2026 |
| L - Commercial | Qui gère | Marie |
| M - Notes | Commentaires | "Intéressé mais veut voir démo" |
| N - Objection | Objection principale | Prix |
| O - Potentiel | Estimation valeur | Élevé/Moyen/Faible |

---

## Statuts Possibles

```
PIPELINE PROSPECTS :

1. NOUVEAU         → Premier contact établi
2. CONTACTÉ        → Discussion initiale faite
3. DÉMO PLANIFIÉE  → RDV fixé pour démonstration
4. DÉMO FAITE      → Démonstration réalisée
5. EN NÉGOCIATION  → Intéressé, discute conditions
6. EN ESSAI        → Période essai 14 jours
7. CONVERTI        → Devenu client payant ✓
8. PERDU           → N'a pas converti
9. REPORTÉ         → À recontacter plus tard
```

---

## Onglet 2 : CLIENTS ACTIFS

| Colonne | Description |
|---------|-------------|
| A - ID Client | C001 |
| B - Restaurant | Nom |
| C - Date Inscription | Quand converti |
| D - Plan | Starter/Pro/Business |
| E - Montant Mensuel | 15 000 / 35 000 / 75 000 |
| F - Date Prochain Paiement | Échéance |
| G - Statut Paiement | À jour / En retard |
| H - Contact Principal | Nom + téléphone |
| I - Parrainages Faits | Nombre de parrainages |
| J - NPS Score | Dernier score satisfaction |
| K - Dernière Interaction | Date dernier contact |
| L - Notes | Commentaires |

---

## Onglet 3 : SUIVI ACTIVITÉ QUOTIDIENNE

| Date | Commercial | Visites | Démos | Signatures | WhatsApp Envoyés | Relances | Notes |
|------|------------|---------|-------|------------|------------------|----------|-------|
| 15/01 | Marie | 8 | 3 | 1 | 15 | 5 | RDV annulé Zone Bois |
| 16/01 | Marie | 10 | 4 | 0 | 20 | 8 | Bon jour prospection |

---

## Onglet 4 : PARRAINAGES

| ID | Client Parrain | Restaurant Parrainé | Date | Statut | Récompense Donnée |
|----|----------------|---------------------|------|--------|-------------------|
| R001 | Chez Tantie | Le Verdoyant | 20/01 | Converti | Oui - 1 mois gratuit |
| R002 | La Terrasse | Maquis du Coin | 22/01 | En essai | En attente |

---

## Formules Utiles Google Sheets

### Compter les prospects par statut
```
=COUNTIF(I:I, "DÉMO PLANIFIÉE")
```

### Taux de conversion Démo → Client
```
=COUNTIF(I:I, "CONVERTI") / COUNTIF(I:I, "DÉMO FAITE") * 100
```

### Prospects à relancer aujourd'hui
```
=COUNTIF(K:K, TODAY())
```

### MRR Total
```
=SUMIF(D:D, "À jour", E:E)
```

---

## Filtres Recommandés

1. **Prospects chauds** : Statut = "DÉMO FAITE" ou "EN NÉGOCIATION"
2. **À relancer aujourd'hui** : Date Relance = Aujourd'hui
3. **Par zone** : Filtrer par Zone pour planifier terrain
4. **Par source** : Analyser quelle source fonctionne le mieux

---

## Code Couleur

| Couleur | Signification |
|---------|---------------|
| 🟢 Vert | Client actif / Converti |
| 🟡 Jaune | En cours (essai, négociation) |
| 🟠 Orange | À relancer |
| 🔴 Rouge | En retard / Perdu |
| ⚪ Gris | Reporté |

---

## Accès et Partage

- **Propriétaire** : Fondateur
- **Éditeur** : Commerciale
- **Lecteur** : (si applicable) Associés

**Lien Google Sheet** : `[À créer et insérer ici]`

---

## Bonnes Pratiques

1. **Mise à jour quotidienne** : La commerciale met à jour chaque soir
2. **Pas de doublons** : Vérifier avant d'ajouter un prospect
3. **Notes détaillées** : Plus on en sait, mieux on peut relancer
4. **Date de relance** : TOUJOURS fixer une prochaine action
5. **Revue hebdo** : Revoir ensemble le pipeline chaque vendredi
