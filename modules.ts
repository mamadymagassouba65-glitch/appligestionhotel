/** Registre des modules : route, libellé, permission de visibilité, drapeau d'activation (hotels.moduleFlags). */
export interface ModuleDef { key: string; label: string; path: string; perm: string; flag: string; ready: boolean; }
export const MODULES: ModuleDef[] = [
  { key: "dashboard", label: "Tableau de bord", path: "/app/dashboard", perm: "dashboard.view", flag: "always", ready: true },
  { key: "reservations", label: "Réservations", path: "/app/reservations", perm: "reservations.view", flag: "reservations", ready: true },
  { key: "frontdesk", label: "Réception", path: "/app/front-desk", perm: "frontdesk.checkin", flag: "frontdesk", ready: true },
  { key: "rooms", label: "Hébergement", path: "/app/rooms", perm: "rooms.view", flag: "rooms", ready: true },
  { key: "guests", label: "Clients & CRM", path: "/app/guests", perm: "guests.view", flag: "guests", ready: true },
  { key: "rates", label: "Tarification & revenus", path: "/app/rates", perm: "settings.manage", flag: "always", ready: false },
  { key: "restaurant", label: "Restaurant, Bar & POS", path: "/app/restaurant", perm: "finance.payment.create", flag: "restaurant", ready: false },
  { key: "services", label: "Services annexes", path: "/app/services", perm: "finance.payment.create", flag: "services", ready: false },
  { key: "finance", label: "Finance & comptabilité", path: "/app/finance", perm: "finance.invoice.view", flag: "finance", ready: true },
  { key: "expenses", label: "Dépenses", path: "/app/expenses", perm: "expenses.view", flag: "expenses", ready: true },
  { key: "inventory", label: "Achats & stocks", path: "/app/inventory", perm: "inventory.view", flag: "inventory", ready: false },
  { key: "maintenance", label: "Maintenance", path: "/app/maintenance", perm: "maintenance.view", flag: "maintenance", ready: false },
  { key: "hr", label: "Ressources humaines", path: "/app/hr", perm: "hr.view", flag: "hr", ready: false },
  { key: "events", label: "Ventes & événements", path: "/app/events", perm: "reservations.view", flag: "events", ready: false },
  { key: "compliance", label: "Qualité & conformité", path: "/app/compliance", perm: "auditlogs.view", flag: "compliance", ready: false },
  { key: "branding", label: "Cachet & Signature", path: "/app/branding/stamps-signatures", perm: "branding.assets.manage", flag: "branding", ready: false },
  { key: "reports", label: "Rapports & statistiques", path: "/app/reports", perm: "reports.view", flag: "reports", ready: true },
  { key: "settings", label: "Administration", path: "/app/settings", perm: "users.manage", flag: "always", ready: true },
  { key: "other", label: "Autres", path: "/app/other", perm: "settings.manage", flag: "always", ready: false },
];
