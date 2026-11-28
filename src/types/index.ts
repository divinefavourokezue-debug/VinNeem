export type UserRole = 'admin' | 'agent' | 'tenant' | 'client';

export interface AdminPermissions {
  viewAgents: boolean;
  createAgents: boolean;
  manageAgents: boolean;
  managePromos: boolean;
  viewAudit: boolean;
  viewFirebaseHealth: boolean;
}

export interface SubAdmin {
  id: string;
  name: string;
  email: string;
  roleTitle?: string;
  accessCode: string;
  tempPassword: string;
  status: 'active' | 'suspended';
  permissions: AdminPermissions;
  createdAt: string;
  createdBy?: string;
}

export interface CurrentUserSession {
  role: UserRole;
  id: string;
  name: string;
  email: string;
  code?: string;
  authToken?: string;
  adminLevel?: 'primary' | 'secondary';
  adminPermissions?: AdminPermissions;
  subAdminDetails?: SubAdmin;
  agentDetails?: Agent;
  tenantDetails?: Tenant;
}

export interface RegisteredUser {
  id: string;
  name: string;
  email: string;
  password: string;
  role: UserRole;
  createdAt: string;
}

export type AgencyThemeColor = 'emerald' | 'sapphire' | 'obsidian' | 'amethyst' | 'crimson' | 'amber';
export type AgencyBannerStyle = 'gradient' | 'classic' | 'geometric' | 'minimal';
export type AgencyCurrency = 'CFA' | 'USD' | 'EUR' | 'GBP';

export interface AgencySettings {
  logoUrl?: string;
  tagline?: string;
  themeColor?: AgencyThemeColor;
  bannerStyle?: AgencyBannerStyle;
  accentBadge?: string;
  currency?: AgencyCurrency;
  managementFeeRate?: number; // Frais de Prestation de Collecte (R.P.C.) default agency % rate (e.g. 10%)
  showRevenueWidget?: boolean;
  showQuotaWidget?: boolean;
  showQuickProvision?: boolean;
  showActivityLog?: boolean;
  showWhatsappLead?: boolean;
  customNotice?: string;
  supportPhone?: string;
  officeAddress?: string;
  receiptStamp?: string;
}

export interface Agent {
  id: string;
  name: string;
  email: string;
  phone: string;
  agency: string;
  licenseNumber: string;
  accessCode: string;
  tempPassword: string;
  listingLimit: number;
  createdAt: string;
  status: 'active' | 'suspended';
  payoutBank: {
    bankName: string;
    accountNumber: string;
    accountName: string;
  };
  agencySettings?: AgencySettings;
}

export interface Tenant {
  id: string;
  name: string;
  email: string;
  phone: string;
  secondaryPhone?: string;
  scPhone?: string; // Téléphone S.C (Sous-couvert)
  propertyId?: string;
  landlordId?: string;
  propertyTitle: string;
  rentAmount: number;
  rentCaution?: number; // Caution Loyer
  oneaCaution?: number; // Caution Eau (ONEA)
  cautionCollectionDate?: string; // Date de collecte de la caution
  startDate: string;
  endDate: string;
  agentId: string;
  tenantCode: string;
  tempPassword: string;
  status: 'active' | 'pending' | 'suspended';
  paymentStatus: 'paid' | 'pending' | 'overdue';
  createdAt: string;
  year?: number | string;
  doorNumber?: string;
  monthlyRpcFee?: number;
}

export interface Landlord {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  agentId: string;
  createdAt: string;
}

export interface PropertyUnit {
  id: string;
  doorNumber: string; // e.g. 'Porte 1'
  doorCode: string; // e.g. 'M1-P1'
  type?: string;
  price: number;
  bedrooms?: number;
  bathrooms?: number;
  status: 'available' | 'rented' | 'maintenance';
  tenantId?: string;
  tenantName?: string;
}

export interface Property {
  id: string;
  mId?: string;
  landlordId?: string;
  title: string;
  location: string;
  price: number;
  type: 'penthouse' | 'villa' | 'duplex' | 'apartment' | 'commercial' | 'studio' | 'celibatorium' | 'ecological';
  bedrooms: number;
  bathrooms: number;
  sqft: number;
  imageUrl: string;
  agentId: string;
  agentName: string;
  status: 'available' | 'rented' | 'reserved';
  description: string;
  features?: string[];
  totalDoors?: number;
  units?: PropertyUnit[];
  managementFeeRate?: number; // Frais de Prestation de Collecte (R.P.C.) per-house % rate (e.g. 10%)
}

export interface PaymentRecord {
  id: string;
  tenantId: string;
  tenantName: string;
  propertyTitle: string;
  doorNumber?: string;
  amount: number;
  date: string;
  type: 'rent' | 'utility' | 'maintenance';
  status: 'verified' | 'pending';
  escrowReference: string;
  monthsCovered?: number;
  isInitialEntry?: boolean;
  rentAmount?: number;
  rentCaution?: number;
  oneaCaution?: number;
}

export interface PromoBanner {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  videoUrl?: string;
  hasChunkedVideo?: boolean;
  videoChunksCount?: number;
  badge: string;
  ctaText: string;
  targetAction: 'explore_properties' | 'rentals' | 'contact_admin';
  companyName?: string;
  whatsappNumber?: string;
}

export interface MaintenanceTicket {
  id: string;
  tenantId: string;
  tenantName: string;
  propertyTitle: string;
  issueTitle: string;
  category: 'plumbing' | 'electrical' | 'hvac' | 'security' | 'other';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'submitted' | 'in_progress' | 'resolved';
  createdAt: string;
  updatedAt: string;
}

export interface OnboardingInquiry {
  id: string;
  applicantName: string;
  email: string;
  phone: string;
  requestedAgency: string;
  estimatedListings: number;
  experienceNotes: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: string;
}

export type ActivityActionType =
  | 'tenant_created'
  | 'tenant_updated'
  | 'tenant_deleted'
  | 'payment_received'
  | 'receipt_issued'
  | 'receipt_deleted'
  | 'property_created'
  | 'property_updated'
  | 'property_deleted'
  | 'landlord_created'
  | 'landlord_updated'
  | 'landlord_deleted'
  | 'ticket_created'
  | 'ticket_updated'
  | 'agent_created'
  | 'agent_updated'
  | 'agent_deleted'
  | 'promo_created'
  | 'promo_updated'
  | 'promo_deleted'
  | 'subadmin_created'
  | 'subadmin_updated'
  | 'subadmin_deleted';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actionType: ActivityActionType;
  title: string;
  description: string;
  actorRole: 'agent' | 'admin' | 'tenant' | 'system';
  actorName: string;
  agentId?: string;
  tenantId?: string;
  tenantName?: string;
  tenantCode?: string;
  propertyId?: string;
  propertyTitle?: string;
  doorNumber?: string;
  amount?: number;
  reference?: string;
  badge?: string;
}
