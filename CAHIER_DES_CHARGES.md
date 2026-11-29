# Cahier des charges — HMS, application de gestion hôtelière multi-établissements
Version 1.0 — 29 novembre 2026 • Stack : Firebase (Auth, Firestore, Storage, Functions, Hosting, App Check) + GitHub (PR, Actions) • Web responsive / PWA

## 1. Objet
Plateforme configurable couvrant la gestion complète d'un hôtel (de l'établissement indépendant au groupe) : réservations, séjours, hébergement, finance, dépenses, achats/stocks, exploitation, RH, rapports. Les modules sont activables par hôtel (`moduleFlags`). Les règles fiscales, comptables et de protection des données sont paramétrables et à valider par pays.

## 2. Décisions retenues
- Navigation hybride : barre supérieure (hôtel actif, notifications, profil) + menu latéral rétractable, construit selon permissions et modules actifs.
- **Housekeeping supprimé** comme module : l'état propre/sale/inspecté est une propriété de la chambre (Hébergement/Réception).
- Rapports journalier, mensuel, annuel ; aperçu puis export PDF, DOCX, XLSX.
- Modules dédiés : Dépenses, Cachet & Signature, Paramètres, Autres.

## 3. Principes
Multi-tenant (`tenantId`/`hotelId` partout, vérifié serveur) • RBAC par rôle/permission/hôtel • traçabilité (audit append-only) • intégrité financière (jamais de suppression : annulation, avoir, contre-écriture) • configuration plutôt que code • modularité • résilience (aucune confirmation financière hors ligne).

## 4. Architecture
Navigateur/PWA → Firebase SDK → Auth / Firestore / Storage / Functions / App Check / Hosting. Les montants faisant foi sont calculés côté serveur ; l'UI n'écrit directement que les référentiels (chambres, clients). Environnements : local (émulateurs), staging, production (projets séparés). GitHub : `main` protégée, `develop`, `feature/*`, `fix/*`, `hotfix/*`, `release/*` ; CI : lint/typecheck, tests, émulateur de règles, audit des dépendances ; déploiement par identité fédérée (sans clé JSON).

## 5. Menus et modules
1 Tableau de bord • 2 Réservations • 3 Réception • 4 Hébergement • 5 Clients & CRM • 6 Tarification & revenus • 7 Restaurant, Bar & POS • 8 Services annexes • 9 Finance & comptabilité • 10 Dépenses • 11 Achats, stocks & fournisseurs • 12 Maintenance • 13 Ressources humaines • 14 Ventes & événements • 15 Qualité, sécurité & conformité • 16 Cachet & Signature • 17 Rapports & statistiques • 18 Administration & paramètres • 19 Autres.

| Module | Exigences clés |
|---|---|
| Tableau de bord | KPI (occupation, ADR, RevPAR, recettes, dépenses, caisse), filtres, widgets par rôle, drill-down |
| Réservations | Individuelles/groupes/entreprises/agences ; anti-chevauchement ; statuts `draft, pending, confirmed, checked_in, checked_out, cancelled, no_show` ; snapshot tarifaire ; toute modification de prix tracée |
| Réception | Arrivées, départs, présents ; check-in (pièces, garantie, état chambre) ; check-out (solde, facture) ; changement de chambre, prolongation ; actions transactionnelles |
| Hébergement | Bâtiments, étages, catégories, chambres, équipements ; états `available, occupied, dirty, clean, inspected, blocked, maintenance, out_of_order` ; historique ; non vendable si bloquée |
| Clients & CRM | Fiches personne/organisation, historique, préférences, consentements, anti-doublons prudent, minimisation et durée de conservation paramétrable |
| Tarification | Grilles par catégorie/saison/canal/entreprise ; suppléments, remises, forfaits, taxes, commissions ; ADR = revenu chambres / chambres vendues ; RevPAR = revenu chambres / chambres vendables |
| Restaurant/POS | Points de vente, tables, menus, commandes, cuisine/bar, room service, transfert sur chambre si séjour actif, annulation motivée |
| Services annexes | Spa, blanchisserie, minibar, parking, navette, excursions, salles ; facturation séparée ou sur la note |
| Finance | Factures, reçus, avoirs, paiements (transactions distinctes), caisses, banques, créances, clôtures ; contre-écritures uniquement |
| Dépenses | `brouillon → soumise → approuvée/rejetée → payée → clôturée` ; séparation demandeur/approbateur ; un seul mouvement de trésorerie par dépense |
| Achats & stocks | Catalogue, fournisseurs, commandes, réceptions, mouvements (entrée, sortie, transfert, ajustement, perte, péremption), inventaires, seuils, méthode de valorisation documentée |
| Maintenance | Équipements, tickets, préventif ; mise hors service de chambre synchronisée |
| RH | Fiches, contrats, planning, pointage, congés ; accès restreint aux données sensibles ; pas de paie réglementaire sans validation locale |
| Ventes & événements | Prospects, devis → contrat → salles/prestations → facture |
| Qualité & conformité | Incidents, réclamations, audits, actions correctives, confidentialité |
| Cachet & Signature | Logo, cachet, signataires, validité, modèles, journal d'usage ; image ≠ signature électronique certifiée ; documents émis figés |
| Rapports | Catalogue, paramètres, aperçu, génération serveur, historique, permissions vérifiées à la génération **et** au téléchargement, liens temporaires |
| Administration | Hôtels, utilisateurs, rôles, devises, langues, fuseaux, taxes, numérotations, sécurité, abonnement |
| Autres | Extensions déclarant permissions, routes, collections, dépendances (aucune extension implicite de droits) |

## 6. Parcours
Réservation : disponibilité → confirmation → attribution → check-in → consommations → facture/encaissement → check-out → chambre `dirty` → archivage.
Dépense : brouillon → soumission → contrôle → approbation → paiement → mouvement de trésorerie → rapport + audit.
Rapport : choix + période + hôtel → permissions → agrégation serveur → aperçu → génération → stockage privé → téléchargement journalisé.
Night Audit : contrôles d'arrivées/départs/folios/caisses → revenus selon heure de clôture et fuseau → rapport → verrouillage de période (tests : changement de date, fuseau, minuit).

## 7. Données Firestore
Racines : `tenants, hotels, users, memberships, roles, permissions, auditLogs, appSettings`. Métier : `rooms, roomCategories, reservations, guests, folios, invoices, payments, expenses, cashSessions, cashMovements, products, stockMovements, suppliers, employees, maintenanceTickets, reports, documentAssets, notifications`.
Règles : `tenantId`/`hotelId` sur chaque document, jamais pris librement du client pour les mutations critiques ; timestamps serveur ; fuseau IANA par hôtel ; **montants en entiers (unités mineures)** ; devise et taux conservés à l'opération ; snapshots tarifaires ; index documentés (`firestore.indexes.json`) ; pagination ; binaires dans Storage (métadonnées en Firestore).

## 8. Sécurité
Rôles : Propriétaire, Directeur général, Directeur d'hôtel, Réceptionniste, Caissier, Comptable, Resp. restauration, Magasinier, Technicien, Resp. RH, Auditeur. Permissions nommées `module.action` (catalogue dans `functions/src/common.ts`). Refus par défaut ; permissions copiées dans `memberships` uniquement par fonction serveur ; App Check ; MFA pour comptes admin/finance ; limitation de débit ; validation stricte des entrées ; journalisation des opérations sensibles ; logs sans données personnelles ; projets et secrets séparés staging/production.

## 9. Fonctions serveur
`bootstrapTenant, changeUserRole, listPermissions, createReservation, cancelReservation, checkInGuest, checkOutGuest, postPayment, refundPayment, createExpense, submitExpense, approveExpense, rejectExpense, payExpense, generateReport, getReportDownloadUrl` ; à venir : `closeCashSession, runNightAudit, issueDocument, confirmReservation`. Toute action financière accepte un `idempotencyKey` ; transactions Firestore pour les mises à jour atomiques ; tâches de réconciliation planifiées.

## 10. PWA / hors ligne
Cache des ressources statiques uniquement ; pas de cache local des données financières, identités, signatures ; état hors ligne visible ; paiements, remboursements, check-in/out et validations exigent une confirmation serveur.

## 11. Tests et recette
Unitaires (tarifs, taxes, nuits, soldes, permissions) • intégration (Emulator Suite) • sécurité (isolation A/B, élévation de privilèges) • E2E (réservation → check-in → consommation → facture → paiement → check-out) • finance (partiel, rejeu, remboursement, écart de caisse) • rapports (exactitude, trois formats) • responsive/PWA • performance.
Critères minimaux : isolation stricte des hôtels ; aucun double paiement/réservation ; dépense payée comptée une fois ; totaux des rapports = transactions sources ; exports lisibles et protégés ; audit complet.

## 12. Plan par lots
0 Cadrage • 1 Fondations (repo, environnements, auth, multi-tenant) • 2 Référentiels • 3 Réservation/réception • 4 Finance • 5 Modules opérationnels • 6 RH/ventes/conformité • 7 Documents/rapports • 8 Industrialisation (PWA, notifications, monitoring, CI/CD, sauvegardes, Night Audit).
Ce dépôt couvre les lots 1 à 4 et le cœur du lot 7.

## 13. Questions ouvertes
Pays pilote et fiscalité • devises • moyens de paiement • numérotation légale • heures d'arrivée/départ et de clôture • seuils d'approbation • conservation des données • niveau hors ligne • niveau de signature (image / électronique simple / certifiée) • sauvegardes (RPO/RTO) • coûts par hôtel.

## 14. Définition de « terminé »
Écran et parcours conformes ; permissions testées côté serveur avec plusieurs rôles ; états erreur/chargement/vide/réseau traités ; tests et règles verts ; actions sensibles auditées et rattachées au tenant/hôtel ; documentation à jour ; staging validé avant production.
