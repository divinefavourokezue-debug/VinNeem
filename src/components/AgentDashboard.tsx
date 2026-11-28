import React, { useState, useEffect } from 'react';
import { Agent, Tenant, Property, PropertyUnit, PaymentRecord, CurrentUserSession, Landlord } from '../types';
import { storageService, subscribeToStore } from '../services/storage';
import { useI18n } from '../services/i18n';
import { AgencySettingsPanel, THEME_CONFIGS } from './AgencySettingsPanel';
import { LandlordManagementPanel } from './LandlordManagementPanel';
import { compressImageFile } from '../utils/imageCompressor';
import { sanitizeUrl, isPasswordHashed } from '../utils/security';
import {
  Building2,
  KeyRound,
  UserPlus,
  Trash2,
  Plus,
  RefreshCw,
  Copy,
  Check,
  Eye,
  EyeOff,
  ShieldCheck,
  Home,
  FileText,
  Pencil,
  Upload,
  X,
  ArrowLeft,
  Sliders,
  DollarSign,
  Megaphone,
  CheckCircle2,
  Sparkles,
  Clock,
  Activity,
  Users,
  Cloud,
  Download,
  AlertTriangle,
  ExternalLink,
  Calendar,
  TrendingUp,
  BarChart3,
  Lock
} from 'lucide-react';
import { EditTenantModal } from './EditTenantModal';
import { AgencyFinanceTracker, calculateTenantDebt, getMonthsPaidForTenant } from './AgencyFinanceTracker';
import { ActivityAuditStream } from './ActivityAuditStream';
import { AgencyAnalyticsDashboard } from './AgencyAnalyticsDashboard';
import { AgentRpcPanel } from './AgentRpcPanel';

interface AgentDashboardProps {
  currentSession: CurrentUserSession;
  agents: Agent[];
  tenants: Tenant[];
  properties: Property[];
  payments: PaymentRecord[];
  onShowToast: (msg: string) => void;
  onOpenReceipt: (payment: PaymentRecord) => void;
  onNavigateHome?: () => void;
  onLoginAsTenant?: (tenant: Tenant) => void;
}

function generateTenantCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `TNT-${num}`;
}

function generateTenantPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$';
  let pass = '';
  for (let i = 0; i < 10; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
}

export const AgentDashboard: React.FC<AgentDashboardProps> = ({
  currentSession,
  agents,
  tenants,
  properties,
  payments,
  onShowToast,
  onOpenReceipt,
  onNavigateHome,
  onLoginAsTenant
}) => {
  const { t, lang } = useI18n();

  const [activeTab, setActiveTab] = useState<'tenants' | 'properties' | 'settings' | 'landlords' | 'payments' | 'finances' | 'rpc' | 'history' | 'analytics'>('tenants');

  const [landlordsList, setLandlordsList] = useState<Landlord[]>(() => storageService.getLandlords());

  useEffect(() => {
    const unsubscribe = subscribeToStore(() => {
      setLandlordsList(storageService.getLandlords());
    });
    return () => unsubscribe();
  }, []);

  const [selectedAgentId, setSelectedAgentId] = useState<string>(() => {
    if (currentSession.agentDetails?.id) return currentSession.agentDetails.id;
    if (currentSession.id) {
      const cleanId = currentSession.id.replace(/^user-/, '');
      const found = agents.find((a) => a.id === cleanId || a.id === currentSession.id);
      if (found) return found.id;
    }
    const asica = agents.find((a) => a.agency.toLowerCase().includes('asica') || a.name.toLowerCase().includes('asica'));
    if (asica) return asica.id;
    return agents[0]?.id || '';
  });

  const currentAgent =
    agents.find((a) => a.id === selectedAgentId) ||
    agents.find((a) =>
      a.id === (currentSession.agentDetails?.id || currentSession.id) ||
      a.id === currentSession.id?.replace(/^user-/, '') ||
      (currentSession.email && a.email.toLowerCase() === currentSession.email.toLowerCase()) ||
      (currentSession.name && (a.name.toLowerCase() === currentSession.name.toLowerCase() || a.agency.toLowerCase() === currentSession.name.toLowerCase()))
    ) ||
    currentSession.agentDetails ||
    agents.find((a) => a.agency.toLowerCase().includes('asica')) ||
    agents[0];

  const agentTenants = currentAgent
    ? tenants.filter((t) => !t.agentId || t.agentId === currentAgent.id || (currentSession.id && t.agentId === currentSession.id))
    : tenants;
  const agentProperties = currentAgent
    ? properties.filter((p) => p.agentId === currentAgent.id || !p.agentId)
    : properties;
  const agentLandlords = currentAgent
    ? landlordsList.filter((l) => l.agentId === currentAgent.id || !l.agentId)
    : landlordsList;
  const totalMonthlyRent = agentTenants.reduce((acc, tn) => acc + (Number(tn.rentAmount) || 0), 0);
  const agentPayments = payments.filter((p) => agentTenants.some((t) => t.id === p.tenantId));
  const totalCollectedMoney = agentPayments
    .filter((p) => p.type === 'rent')
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const currentDateRef = new Date();
  const overdueTenantsCount = agentTenants.filter(
    (t) => calculateTenantDebt(t, agentPayments, currentDateRef, lang).unpaidMonthsCount > 0
  ).length;

  const settings = currentAgent.agencySettings || {};
  const currentTheme = THEME_CONFIGS[settings.themeColor || 'emerald'] || THEME_CONFIGS.emerald;

  const handleUpdateAgent = (updatedAgent: Agent) => {
    storageService.saveAgent(updatedAgent);
    if (currentSession.role === 'agent' && (currentSession.id === updatedAgent.id || currentSession.agentDetails?.id === updatedAgent.id)) {
      storageService.setSession({
        ...currentSession,
        name: updatedAgent.name,
        agentDetails: updatedAgent
      });
    }
  };

  const [manualApprovalMonths, setManualApprovalMonths] = useState<Record<string, number>>({});

  const handleConfirmManualPayment = (tenant: Tenant, months: number = 1) => {
    const safeMonths = Math.max(1, months);
    const newPayment: PaymentRecord = {
      id: `pay-${Date.now()}`,
      tenantId: tenant.id,
      tenantName: tenant.name,
      propertyTitle: tenant.propertyTitle,
      doorNumber: tenant.doorNumber,
      amount: tenant.rentAmount * safeMonths,
      date: new Date().toISOString().split('T')[0],
      type: 'rent',
      status: 'verified',
      escrowReference: `PHYS-${Math.floor(100000 + Math.random() * 900000)}`,
      monthsCovered: safeMonths
    };
    storageService.savePayment(newPayment);

    // Update tenant status
    storageService.saveTenant({
      ...tenant,
      paymentStatus: 'paid'
    });

    onShowToast(
      lang === 'fr'
        ? `Paiement physique validé (${safeMonths} mois - ${(tenant.rentAmount * safeMonths).toLocaleString()} CFA) pour ${tenant.name}`
        : `Physical payment verified (${safeMonths} months - ${(tenant.rentAmount * safeMonths).toLocaleString()} CFA) for ${tenant.name}`
    );
  };

  // Tenant Provisioning Form State
  const [tenantName, setTenantName] = useState('');
  const [tenantPhone, setTenantPhone] = useState('+226 70 55 12 09');
  const [tenantSecondaryPhone, setTenantSecondaryPhone] = useState('');
  const [tenantScPhone, setTenantScPhone] = useState('');
  const [rentCaution, setRentCaution] = useState<number>(0);
  const [oneaCaution, setOneaCaution] = useState<number>(0);
  const [cautionCollectionDate, setCautionCollectionDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [propertyTitle, setPropertyTitle] = useState(() => agentProperties[0]?.title || '');
  const [rentAmount, setRentAmount] = useState(() => {
    const firstProp = agentProperties[0];
    const firstAvail = firstProp?.units?.find((u) => u.status === 'available') || firstProp?.units?.[0];
    return firstAvail?.price ?? firstProp?.price ?? 0;
  });
  const [leaseYear, setLeaseYear] = useState(() => String(new Date().getFullYear()));
  const [doorNumber, setDoorNumber] = useState(() => {
    const firstProp = agentProperties[0];
    const firstAvail = firstProp?.units?.find((u) => u.status === 'available') || firstProp?.units?.[0];
    return firstAvail?.doorNumber || 'Porte 1';
  });
  const [moveInDate, setMoveInDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [monthlyRpcFee, setMonthlyRpcFee] = useState(() => {
    const firstProp = agentProperties[0];
    const firstAvail = firstProp?.units?.find((u) => u.status === 'available') || firstProp?.units?.[0];
    return firstAvail?.price ?? firstProp?.price ?? 0;
  });
  const [tenantCode, setTenantCode] = useState(() => generateTenantCode());
  const [tenantProvisionPassword, setTenantProvisionPassword] = useState(() => generateTenantPassword());
  const [showTenantDirPassword, setShowTenantDirPassword] = useState<Record<string, boolean>>({});
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [isSavingTenant, setIsSavingTenant] = useState(false);
  const [isRefreshingCloud, setIsRefreshingCloud] = useState(false);
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
  const [issuedTenantCreds, setIssuedTenantCreds] = useState<{
    name: string;
    tenantCode: string;
    plainPassword: string;
  } | null>(null);

  const handleResetTenantPassword = async (tn: Tenant) => {
    const newPlain = generateTenantPassword();
    try {
      await storageService.saveTenant({
        ...tn,
        tempPassword: newPlain
      });
      setIssuedTenantCreds({
        name: tn.name,
        tenantCode: tn.tenantCode || 'TNT-000000',
        plainPassword: newPlain
      });
      onShowToast(
        lang === 'fr'
          ? `Nouveau mot de passe chiffré généré pour ${tn.name} !`
          : `New encrypted password generated for ${tn.name}!`
      );
    } catch (err: any) {
      onShowToast(
        lang === 'fr'
          ? `Erreur lors de la réinitialisation : ${err?.message || 'Erreur réseau'}`
          : `Reset error: ${err?.message || 'Network error'}`
      );
    }
  };

  const handleUpdateTenant = async (updatedTenant: Tenant) => {
    try {
      await storageService.saveTenant(updatedTenant);
      onShowToast(
        lang === 'fr'
          ? `Informations de ${updatedTenant.name} (Entrée: ${updatedTenant.startDate}) enregistrées !`
          : `Resident ${updatedTenant.name} (Move-in: ${updatedTenant.startDate}) saved successfully!`
      );
    } catch (err: any) {
      onShowToast(
        lang === 'fr'
          ? `Erreur lors de la mise à jour : ${err?.message || 'Erreur réseau'}`
          : `Update error: ${err?.message || 'Network error'}`
      );
    }
  };

  const handleManualCloudRefresh = async () => {
    setIsRefreshingCloud(true);
    try {
      const res = await storageService.refreshFromCloud();
      if (res.success) {
        onShowToast(
          lang === 'fr'
            ? `Synchronisation Cloud : ${res.count} locataires à jour depuis Firebase.`
            : `Cloud Synced: ${res.count} residents updated from Firebase.`
        );
      } else {
        onShowToast(
          lang === 'fr'
            ? `Erreur sync : ${res.error}`
            : `Sync error: ${res.error}`
        );
      }
    } finally {
      setIsRefreshingCloud(false);
    }
  };

  // Normalize property codes on load if any duplicates exist
  useEffect(() => {
    storageService.normalizePropertyCodes();
  }, []);

  // Automatically sync assigned property, default available door, and monthly rent when properties load/change
  useEffect(() => {
    if (agentProperties.length > 0) {
      const match = agentProperties.find((p) => p.title === propertyTitle);
      if (!match) {
        const firstProp = agentProperties[0];
        const firstAvail = firstProp.units?.find((u) => u.status === 'available') || firstProp.units?.[0];
        setPropertyTitle(firstProp.title);
        if (firstAvail) {
          setDoorNumber(firstAvail.doorNumber);
          setRentAmount(firstAvail.price);
          setMonthlyRpcFee(firstAvail.price);
        } else {
          setDoorNumber('Porte 1');
          setRentAmount(firstProp.price);
          setMonthlyRpcFee(firstProp.price);
        }
      } else if (match.units && match.units.length > 0) {
        const currentUnit = match.units.find((u) => u.doorNumber === doorNumber || u.doorCode === doorNumber);
        if (!currentUnit || currentUnit.status === 'rented') {
          const firstAvail = match.units.find((u) => u.status === 'available');
          if (firstAvail) {
            setDoorNumber(firstAvail.doorNumber);
            setRentAmount(firstAvail.price);
            setMonthlyRpcFee(firstAvail.price);
          }
        }
      }
    } else {
      setPropertyTitle('');
      setDoorNumber('');
      setRentAmount(0);
      setMonthlyRpcFee(0);
    }
  }, [agentProperties, propertyTitle]);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCodeId(id);
    onShowToast(lang === 'fr' ? 'Copié !' : 'Copied!');
    setTimeout(() => setCopiedCodeId(null), 2000);
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantName.trim()) {
      onShowToast(lang === 'fr' ? 'Veuillez saisir le nom du résident.' : 'Please enter tenant name.');
      return;
    }

    const matchedProp = agentProperties.find((p) => p.title === propertyTitle);
    if (!matchedProp) {
      onShowToast(
        lang === 'fr'
          ? 'Veuillez d’abord sélectionner ou enregistrer une propriété dans le Portefeuille.'
          : 'Please select or register a property in the Property Portfolio first.'
      );
      return;
    }

    let matchedUnit: PropertyUnit | undefined;
    if (matchedProp.units && matchedProp.units.length > 0) {
      const availableUnits = matchedProp.units.filter((u) => u.status === 'available');
      if (availableUnits.length === 0) {
        onShowToast(
          lang === 'fr'
            ? 'Toutes les portes de cette propriété sont déjà occupées.'
            : 'All doors in this property are currently occupied.'
        );
        return;
      }
      matchedUnit = matchedProp.units.find(
        (u) => u.doorNumber === doorNumber || u.doorCode === doorNumber || `${u.doorNumber} (${u.doorCode})` === doorNumber
      );
      if (!matchedUnit) {
        onShowToast(
          lang === 'fr'
            ? 'Veuillez sélectionner une porte valide dans la liste.'
            : 'Please select a valid door unit from the list.'
        );
        return;
      }
      if (matchedUnit.status === 'rented') {
        onShowToast(
          lang === 'fr'
            ? `La porte ${matchedUnit.doorNumber} est déjà occupée. Choisissez une autre porte.`
            : `Door ${matchedUnit.doorNumber} is already occupied. Please choose another door.`
        );
        return;
      }
    }

    setIsSavingTenant(true);

    try {
      const typedRent = Number(monthlyRpcFee);
      const finalRent =
        typedRent > 0
          ? typedRent
          : matchedUnit && Number(matchedUnit.price) > 0
          ? Number(matchedUnit.price)
          : Number(rentAmount) || Number(matchedProp.price) || 0;

      let finalTenantCode = tenantCode.trim() || generateTenantCode();
      while (tenants.some((t) => t.tenantCode === finalTenantCode)) {
        finalTenantCode = generateTenantCode();
      }

      const emailSlug =
        tenantName
          .trim()
          .replace(/\s+/g, '.')
          .toLowerCase()
          .replace(/[^a-z0-9.]/g, '') || 'resident';
      const baseEmail = `${emailSlug}@tenant.local`;
      const emailTaken =
        tenants.some((t) => t.email.toLowerCase() === baseEmail) ||
        storageService.getUsers().some((u) => u.email.toLowerCase() === baseEmail);
      const email = emailTaken ? `${emailSlug}.${finalTenantCode.toLowerCase()}@tenant.local` : baseEmail;

      const targetAgentId = currentAgent?.id || currentSession.id || 'agent-1792581416741';
      const plainPassword = tenantProvisionPassword.trim() || generateTenantPassword();
      const canonicalDoorNumber = matchedUnit ? matchedUnit.doorNumber : doorNumber.trim() || 'Porte 1';

      const newTenant: Tenant = {
        id: `tenant-${Date.now()}`,
        name: tenantName.trim(),
        email,
        phone: tenantPhone.trim() || '+226 70 55 12 09',
        secondaryPhone: tenantSecondaryPhone.trim() || undefined,
        scPhone: tenantScPhone.trim() || undefined,
        propertyId: matchedProp.id,
        landlordId: matchedProp.landlordId,
        propertyTitle: matchedProp.title,
        rentAmount: finalRent,
        rentCaution: Number(rentCaution) || 0,
        oneaCaution: Number(oneaCaution) || 0,
        cautionCollectionDate: cautionCollectionDate || moveInDate,
        startDate: moveInDate,
        endDate: new Date(new Date(moveInDate).getTime() + 365 * 86400000).toISOString().split('T')[0],
        agentId: targetAgentId,
        tenantCode: finalTenantCode,
        tempPassword: plainPassword,
        status: 'active',
        paymentStatus: 'paid',
        createdAt: new Date().toISOString(),
        year: leaseYear || moveInDate.slice(0, 4),
        doorNumber: canonicalDoorNumber,
        monthlyRpcFee: finalRent
      };

      await storageService.saveTenant(newTenant);

      // Synchronize door unit status on the property
      if (matchedProp.units && matchedProp.units.length > 0 && matchedUnit) {
        const updatedUnits = matchedProp.units.map((u) =>
          u.id === matchedUnit!.id
            ? {
                ...u,
                status: 'rented' as const,
                tenantId: newTenant.id,
                tenantName: newTenant.name
              }
            : u
        );
        const allRented = updatedUnits.every((u) => u.status === 'rented');
        await storageService.saveProperty({
          ...matchedProp,
          units: updatedUnits,
          status: allRented ? 'rented' : 'available'
        });

        const nextAvail = updatedUnits.find((u) => u.status === 'available');
        if (nextAvail) {
          setDoorNumber(nextAvail.doorNumber);
          setRentAmount(nextAvail.price);
          setMonthlyRpcFee(nextAvail.price);
        }
      } else {
        await storageService.saveProperty({
          ...matchedProp,
          status: 'rented'
        });
      }

      setIssuedTenantCreds({
        name: newTenant.name,
        tenantCode: finalTenantCode,
        plainPassword
      });

      onShowToast(
        lang === 'fr'
          ? `Résident ${newTenant.name} enregistré et synchronisé sur Firebase avec succès !`
          : `Resident ${newTenant.name} registered and synced to Firebase successfully!`
      );

      setTenantName('');
      setTenantPhone('+226 70 55 12 09');
      setTenantSecondaryPhone('');
      setTenantScPhone('');
      setRentCaution(0);
      setOneaCaution(0);
      setCautionCollectionDate(new Date().toISOString().split('T')[0]);
      setTenantCode(generateTenantCode());
      setTenantProvisionPassword(generateTenantPassword());
    } catch (err: any) {
      console.error('Failed to create tenant:', err);
      onShowToast(
        lang === 'fr'
          ? `Erreur de synchronisation Firebase : ${err?.message || 'Échec de connexion'}`
          : `Firebase sync error: ${err?.message || 'Connection failure'}`
      );
    } finally {
      setIsSavingTenant(false);
    }
  };

  const [tenantToDelete, setTenantToDelete] = useState<Tenant | null>(null);
  const [isDeletingTenant, setIsDeletingTenant] = useState(false);

  const executeDeleteTenant = async (id: string) => {
    setIsDeletingTenant(true);
    try {
      await storageService.deleteTenant(id);
      onShowToast(
        lang === 'fr'
          ? 'Bail résilié et locataire supprimé avec succès. La porte est désormais disponible !'
          : 'Lease terminated & resident deleted successfully. The door is now available!'
      );
    } catch (err: any) {
      console.error('Delete tenant error:', err);
      onShowToast(
        lang === 'fr' ? 'Erreur lors de la suppression' : 'Error deleting resident'
      );
    } finally {
      setIsDeletingTenant(false);
      setTenantToDelete(null);
    }
  };

  // Property Management State
  const [propertyModalOpen, setPropertyModalOpen] = useState(false);
  const [editingPropertyId, setEditingPropertyId] = useState<string | null>(null);
  const [propertyToDelete, setPropertyToDelete] = useState<Property | null>(null);
  const [propMCode, setPropMCode] = useState(() => storageService.getNextPropertyCode());
  const [propTitle, setPropTitle] = useState('');
  const [landlordId, setLandlordId] = useState('');
  const [propType, setPropType] = useState<Property['type']>('apartment');
  const [propLocation, setPropLocation] = useState('');
  const [propBedrooms, setPropBedrooms] = useState(2);
  const [propBathrooms, setPropBathrooms] = useState(1);
  const [propSqft, setPropSqft] = useState(1200);
  const [propStatus, setPropStatus] = useState<Property['status']>('available');
  const [propDescription, setPropDescription] = useState('');
  const [propImageUrl, setPropImageUrl] = useState('');
  const [totalDoors, setTotalDoors] = useState<number>(1);
  const [doorsList, setDoorsList] = useState<PropertyUnit[]>([]);
  const [propManagementFeeRate, setPropManagementFeeRate] = useState<number>(10);
  const [expandedPropertyUnits, setExpandedPropertyUnits] = useState<Record<string, boolean>>({});



  const handleDownloadBackup = () => {
    const json = storageService.exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vinneem-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onShowToast(lang === 'fr' ? 'Sauvegarde JSON téléchargée avec succès' : 'Backup JSON downloaded successfully');
  };

  const handleImportBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      const text = evt.target?.result as string;
      const res = await storageService.importBackupJson(text);
      if (res.success) {
        onShowToast(lang === 'fr' ? 'Données restaurées et envoyées à Firebase !' : 'Data restored and pushed to Firebase!');
      } else {
        onShowToast(lang === 'fr' ? `Erreur d'import : ${res.message}` : `Import error: ${res.message}`);
      }
    };
    reader.readAsText(file);
  };

  const generateDefaultDoors = (count: number, code: string, basePrice: number, baseType: string): PropertyUnit[] => {
    const list: PropertyUnit[] = [];
    for (let i = 1; i <= count; i++) {
      list.push({
        id: `${code}-P${i}`,
        doorNumber: `Porte ${i}`,
        doorCode: `${code}-P${i}`,
        type: baseType === 'celibatorium' ? 'Chambre-salon' : baseType === 'commercial' ? 'Magasin / Boutique' : baseType === 'studio' ? 'Studio' : 'Appartement',
        price: basePrice,
        bedrooms: 2,
        bathrooms: 1,
        status: 'available'
      });
    }
    return list;
  };

  const handleOpenNewProperty = (defaultLandlordId: string = '') => {
    const nextCode = storageService.getNextPropertyCode();
    setPropMCode(nextCode);
    setEditingPropertyId(null);
    setPropTitle('');
    setLandlordId(defaultLandlordId);
    setPropType('apartment');
    setPropLocation('');
    setPropBedrooms(2);
    setPropBathrooms(1);
    setPropSqft(1200);
    setPropStatus('available');
    setPropDescription('');
    setPropImageUrl('https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=80');
    setTotalDoors(1);
    setDoorsList(generateDefaultDoors(1, nextCode, 0, 'apartment'));
    setPropManagementFeeRate(currentAgent.agencySettings?.managementFeeRate ?? 10);
    setPropertyModalOpen(true);
  };

  const handleEditProperty = (prop: Property) => {
    const existingCode = prop.mId || prop.title.match(/^M(\d+)/i)?.[0]?.toUpperCase() || 'M1';
    setPropMCode(existingCode);
    setEditingPropertyId(prop.id);
    setPropTitle(prop.title.replace(/^M\d+\s*[-:]\s*/i, ''));
    setLandlordId(prop.landlordId || '');
    setPropType(prop.type);
    setPropLocation(prop.location);
    setPropBedrooms(prop.bedrooms);
    setPropBathrooms(prop.bathrooms);
    setPropSqft(prop.sqft);
    setPropStatus(prop.status);
    setPropDescription(prop.description);
    setPropImageUrl(prop.imageUrl);
    setPropManagementFeeRate(prop.managementFeeRate ?? currentAgent.agencySettings?.managementFeeRate ?? 10);
    const count = prop.totalDoors || prop.units?.length || 1;
    setTotalDoors(count);
    if (prop.units && prop.units.length > 0) {
      setDoorsList(prop.units);
    } else {
      setDoorsList(generateDefaultDoors(count, existingCode, prop.price, prop.type));
    }
    setPropertyModalOpen(true);
  };

  const handleDoorsCountChange = (newCount: number) => {
    const highestRentedIndex = doorsList.reduce((max, u, idx) => (u.status === 'rented' ? idx + 1 : max), 1);
    const requestedCount = Math.max(1, Math.min(50, newCount));
    if (requestedCount < highestRentedIndex) {
      onShowToast(
        lang === 'fr'
          ? `Impossible de réduire en dessous de ${highestRentedIndex} portes car la porte ${highestRentedIndex} est actuellement louée.`
          : `Cannot reduce below ${highestRentedIndex} doors while Door ${highestRentedIndex} is occupied.`
      );
    }
    const safeCount = Math.max(highestRentedIndex, requestedCount);
    setTotalDoors(safeCount);
    setDoorsList((prev) => {
      const updated: PropertyUnit[] = [];
      const defaultDoorPrice = prev[0]?.price || 0;
      for (let i = 1; i <= safeCount; i++) {
        const existing = prev[i - 1];
        if (existing) {
          updated.push(existing);
        } else {
          updated.push({
            id: `${propMCode}-P${i}`,
            doorNumber: `Porte ${i}`,
            doorCode: `${propMCode}-P${i}`,
            type: propType === 'celibatorium' ? 'Chambre-salon' : propType === 'commercial' ? 'Magasin / Boutique' : propType === 'studio' ? 'Studio' : 'Appartement',
            price: defaultDoorPrice,
            bedrooms: 2,
            bathrooms: 1,
            status: 'available'
          });
        }
      }
      return updated;
    });
  };

  const handleUpdateDoorField = (index: number, field: keyof PropertyUnit, value: any) => {
    setDoorsList((prev) => {
      const copy = [...prev];
      if (copy[index]) {
        copy[index] = { ...copy[index], [field]: value };
      }
      return copy;
    });
  };

  const handleSavePropertyForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propTitle || !propLocation) {
      onShowToast(lang === 'fr' ? 'Veuillez saisir le titre et la localisation.' : 'Please enter title and location.');
      return;
    }

    const cleanedTitle = propTitle.replace(/^M\d+\s*[-:]\s*/i, '').trim();
    const finalTitle = `${propMCode} - ${cleanedTitle || propTitle}`;

    // Ensure final units
    const finalUnits = (doorsList.length > 0 ? doorsList : generateDefaultDoors(totalDoors, propMCode, 0, propType)).map((u, i) => ({
      ...u,
      id: u.id || `${propMCode}-P${i + 1}`,
      doorCode: u.doorCode || `${propMCode}-P${i + 1}`,
      doorNumber: u.doorNumber || `Porte ${i + 1}`,
      price: Number(u.price) || 0
    }));

    const hasAvailable = finalUnits.some((u) => u.status === 'available');
    const finalStatus: Property['status'] = hasAvailable ? 'available' : 'rented';

    const calculatedPrice = finalUnits[0]?.price || 0;

    const propertyItem: Property = {
      id: editingPropertyId || `prop-${Date.now()}`,
      mId: propMCode,
      landlordId: landlordId || undefined,
      title: finalTitle,
      type: propType,
      location: propLocation,
      price: calculatedPrice,
      bedrooms: Number(propBedrooms),
      bathrooms: Number(propBathrooms),
      sqft: Number(propSqft),
      status: finalStatus,
      description: propDescription || finalTitle,
      features: [],
      imageUrl: sanitizeUrl(propImageUrl, 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=80'),
      agentId: currentAgent?.id || currentSession.id,
      agentName: currentAgent?.name || currentSession.name,
      totalDoors: finalUnits.length,
      units: finalUnits,
      managementFeeRate: Number(propManagementFeeRate) || 10
    };

    await storageService.saveProperty(propertyItem);
    storageService.syncAllPropertyUnitsWithActiveTenants(true);
    setPropertyModalOpen(false);
    onShowToast(
      editingPropertyId
        ? (lang === 'fr' ? 'Propriété et sous-logements modifiés avec succès !' : 'Property and doors updated successfully!')
        : (lang === 'fr' ? `Nouvelle maison ${propMCode} (${finalUnits.length} portes) ajoutée !` : `New property ${propMCode} (${finalUnits.length} doors) added!`)
    );
  };

  const handleDeletePropertyItem = (p: Property) => {
    setPropertyToDelete(p);
  };

  const executeDeleteProperty = (id: string) => {
    storageService.deleteProperty(id);
    setPropertyToDelete(null);
    onShowToast(lang === 'fr' ? 'Propriété supprimée avec succès' : 'Property deleted successfully');
  };

  const handlePropertyImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImageFile(file, 1280, 960, 0.75);
        setPropImageUrl(compressed);
        onShowToast(lang === 'fr' ? 'Photo optimisée et chargée !' : 'Picture optimized and uploaded!');
      } catch (err) {
        console.error('Image compression failed:', err);
        onShowToast(lang === 'fr' ? 'Erreur lors du traitement de l’image.' : 'Failed to process image.');
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6 animate-in fade-in">
      

      {/* Agency Branded Hero Banner */}
      <div
        className={`text-white rounded-3xl p-6 sm:p-8 shadow-xl border relative overflow-hidden transition-all duration-300 flex flex-col lg:flex-row lg:items-center justify-between gap-6 ${
          currentTheme.bannerBg
        } ${currentTheme.bannerBorder} ${
          settings.bannerStyle === 'gradient'
            ? currentTheme.gradientClass
            : settings.bannerStyle === 'geometric'
            ? 'bg-radial from-slate-900 via-neutral-950 to-black'
            : ''
        }`}
      >
        {settings.bannerStyle === 'geometric' && (
          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px] pointer-events-none" />
        )}

        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center gap-5">
          {/* Agency Logo */}
          <div className="relative group shrink-0">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-white/10 border-2 border-white/20 shadow-md flex items-center justify-center">
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={currentAgent.agency}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Building2 className="w-8 h-8 text-white/80" />
              )}
            </div>
            <button
              onClick={() => setActiveTab('settings')}
              title={lang === 'fr' ? 'Personnaliser le logo et la marque' : 'Customize logo & branding'}
              className="absolute -bottom-1 -right-1 p-1.5 bg-black/80 hover:bg-black text-white rounded-lg border border-white/30 text-[10px] font-bold shadow-xs cursor-pointer flex items-center gap-1"
            >
              <Sliders className="w-3 h-3" />
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ${currentTheme.badgeBg} ${currentTheme.badgeText} ${currentTheme.badgeBorder}`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>{settings.accentBadge || currentAgent.agency}</span>
              </div>
              <span className="text-xs text-white/60 font-mono font-bold bg-white/10 px-2.5 py-0.5 rounded-full">
                {currentAgent.accessCode}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                {currentAgent.agency}
              </h1>
              {agents.length > 1 && (
                <select
                  value={currentAgent.id}
                  onChange={(e) => setSelectedAgentId(e.target.value)}
                  className="bg-black/50 text-white text-xs font-bold px-3 py-1.5 rounded-xl border border-white/25 focus:outline-none cursor-pointer"
                  title={lang === 'fr' ? "Changer d'agence" : "Switch agency"}
                >
                  {agents.map((ag) => (
                    <option key={ag.id} value={ag.id} className="bg-neutral-900 text-white">
                      {ag.agency} ({ag.name})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {settings.tagline && (
              <p className={`text-xs sm:text-sm font-medium ${currentTheme.accentText}`}>
                {settings.tagline}
              </p>
            )}

            <p className="text-xs text-white/70 font-medium pt-0.5">
              {lang === 'fr' ? 'Mandataire :' : 'Managing Principal:'} <span className="text-white font-bold">{currentAgent.name}</span> · {lang === 'fr' ? 'Licence :' : 'License:'} {currentAgent.licenseNumber}
              {settings.supportPhone && (
                <> · <span>{settings.supportPhone}</span></>
              )}
            </p>
          </div>
        </div>

        {/* Dynamic Metric Widgets */}
        <div className="relative z-10 flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
          {settings.showQuotaWidget !== false && (
            <div 
              onClick={() => setActiveTab('tenants')}
              className={`${currentTheme.statCardBg} border ${currentTheme.statCardBorder} px-4 py-3 rounded-2xl text-center min-w-[95px] cursor-pointer hover:opacity-90 transition-opacity`}
              title={lang === 'fr' ? 'Voir les Locataires' : 'View Residents'}
            >
              <span className={`text-[10px] uppercase font-bold tracking-wider block ${currentTheme.accentText}`}>
                {lang === 'fr' ? 'Locataires Actifs' : 'Active Residents'}
              </span>
              <span className="text-2xl font-black text-white">{agentTenants.length}</span>
            </div>
          )}

          {settings.showQuotaWidget !== false && (
            <div 
              onClick={() => setActiveTab('properties')}
              className={`${currentTheme.statCardBg} border ${currentTheme.statCardBorder} px-4 py-3 rounded-2xl text-center min-w-[105px] cursor-pointer hover:opacity-90 transition-opacity`}
              title={lang === 'fr' ? 'Voir les Propriétés' : 'View Properties'}
            >
              <span className={`text-[10px] uppercase font-bold tracking-wider block ${currentTheme.accentText}`}>
                {lang === 'fr' ? 'Propriétés' : 'Properties'}
              </span>
              <span className="text-2xl font-black text-white">
                {agentProperties.length}
              </span>
            </div>
          )}

          {settings.showQuotaWidget !== false && (
            <div 
              onClick={() => setActiveTab('landlords')}
              className={`${currentTheme.statCardBg} border ${currentTheme.statCardBorder} px-4 py-3 rounded-2xl text-center min-w-[105px] cursor-pointer hover:opacity-90 transition-opacity`}
              title={lang === 'fr' ? 'Voir les Propriétaires' : 'View Landlords'}
            >
              <span className={`text-[10px] uppercase font-bold tracking-wider block ${currentTheme.accentText}`}>
                {lang === 'fr' ? 'Propriétaires' : 'Landlords'}
              </span>
              <span className="text-2xl font-black text-white">
                {agentLandlords.length}
              </span>
            </div>
          )}

          {/* Financial Stats Widget */}
          <div 
            onClick={() => setActiveTab('finances')}
            className={`${currentTheme.statCardBg} border ${currentTheme.statCardBorder} px-4 py-3 rounded-2xl text-center min-w-[125px] cursor-pointer hover:opacity-90 transition-opacity`}
            title={lang === 'fr' ? 'Voir les Statistiques Financières & Impayés' : 'View Financial Statistics & Arrears'}
          >
            <span className={`text-[10px] uppercase font-bold tracking-wider block ${currentTheme.accentText}`}>
              {lang === 'fr' ? 'Total Encaissé' : 'Total Collected'}
            </span>
            <span className="text-lg sm:text-xl font-black text-white font-mono block">
              {(totalCollectedMoney / 1000).toLocaleString()}k <span className="text-[11px] text-white/80">CFA</span>
            </span>
            {overdueTenantsCount > 0 ? (
              <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-rose-500 text-white inline-block mt-0.5">
                {overdueTenantsCount} {lang === 'fr' ? 'en retard' : 'overdue'}
              </span>
            ) : (
              <span className="text-[9px] font-extrabold text-emerald-300 inline-block mt-0.5">
                {lang === 'fr' ? 'À jour 100%' : '100% up to date'}
              </span>
            )}
          </div>

          {/* Quick Customize Action Button */}
          <button
            onClick={() => setActiveTab('settings')}
            className="px-3.5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs flex flex-col items-center justify-center transition-colors cursor-pointer"
            title={lang === 'fr' ? 'Personnaliser l’Agence' : 'Customize Agency Branding'}
          >
            <Sliders className="w-4 h-4 mb-0.5 text-white" />
            <span className="text-[10px]">{lang === 'fr' ? 'Marque' : 'Brand'}</span>
          </button>
        </div>
      </div>



      {/* Navigation Tabs */}
      <div className="flex flex-wrap p-1.5 bg-emerald-100/70 rounded-2xl border border-emerald-200 max-w-5xl gap-1">
        <button
          onClick={() => setActiveTab('tenants')}
          className={`flex-1 py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'tenants'
              ? `${currentTheme.activeTab}`
              : 'text-neutral-700 hover:text-neutral-950'
          }`}
        >
          {lang === 'fr' ? 'Gestion & Provisionnement Locataires' : 'Resident Provisioning & Directory'}
        </button>
        <button
          onClick={() => setActiveTab('properties')}
          className={`flex-1 py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'properties'
              ? `${currentTheme.activeTab}`
              : 'text-neutral-700 hover:text-neutral-950'
          }`}
        >
          {lang === 'fr' ? 'Portefeuille de Propriétés' : 'Property Portfolio'}
        </button>
        <button
          onClick={() => setActiveTab('landlords')}
          className={`flex-1 py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            activeTab === 'landlords'
              ? `${currentTheme.activeTab}`
              : 'text-neutral-700 hover:text-neutral-950'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>{lang === 'fr' ? 'Propriétaires' : 'Landlords'}</span>
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 ml-0.5">
            {agentLandlords.length}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('settings')}
          className={`flex-1 py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            activeTab === 'settings'
              ? `${currentTheme.activeTab}`
              : 'text-neutral-700 hover:text-neutral-950'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>{lang === 'fr' ? 'Paramètres & Marque' : 'Agency Branding'}</span>
          {settings.logoUrl && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('payments')}
          className={`flex-1 py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            activeTab === 'payments'
              ? `${currentTheme.activeTab}`
              : 'text-neutral-700 hover:text-neutral-950'
          }`}
        >
          <DollarSign className="w-3.5 h-3.5" />
          <span>{lang === 'fr' ? 'Paiements' : 'Payments'}</span>
        </button>
        <button
          onClick={() => setActiveTab('finances')}
          className={`flex-1 py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            activeTab === 'finances'
              ? `${currentTheme.activeTab}`
              : 'text-neutral-700 hover:text-neutral-950'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>{lang === 'fr' ? 'Statistiques' : 'Finances'}</span>
          {overdueTenantsCount > 0 && (
            <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-rose-600 text-white ml-0.5">
              {overdueTenantsCount}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('rpc')}
          className={`flex-1 py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            activeTab === 'rpc'
              ? `${currentTheme.activeTab}`
              : 'text-neutral-700 hover:text-neutral-950'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>RPC</span>
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`flex-1 py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            activeTab === 'history'
              ? `${currentTheme.activeTab}`
              : 'text-neutral-700 hover:text-neutral-950'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>{lang === 'fr' ? 'Historique' : 'History'}</span>
        </button>
        <button
          onClick={() => setActiveTab('analytics')}
          className={`flex-1 py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            activeTab === 'analytics'
              ? `${currentTheme.activeTab}`
              : 'text-neutral-700 hover:text-neutral-950'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5 text-amber-500" />
          <span>{lang === 'fr' ? 'Analytiques Executive' : 'Porter Analytics'}</span>
          <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
        </button>
      </div>

      {/* TAB: RPC GÉNÉRAL & RPC PAR PROPRIÉTAIRE */}
      {activeTab === 'rpc' && (
        <AgentRpcPanel
          tenants={agentTenants}
          properties={agentProperties}
          landlords={agentLandlords}
          onEditTenant={(t) => setEditingTenant(t)}
        />
      )}

      {/* EXECUTIVE PORTER ANALYTICS DASHBOARD */}
      {activeTab === 'analytics' && (
        <AgencyAnalyticsDashboard
          currentAgent={currentAgent}
          properties={agentProperties}
          tenants={agentTenants}
          payments={agentPayments}
          onShowToast={onShowToast}
        />
      )}

      {/* TAB 3: LANDLORDS */}
      {activeTab === 'landlords' && (
        <LandlordManagementPanel 
          currentSession={currentSession} 
          onShowToast={onShowToast} 
          lang={lang} 
          properties={agentProperties}
          onRegisterProperty={(landlordId) => {
            setActiveTab('properties');
            handleOpenNewProperty(landlordId);
          }}
        />
      )}

      {/* TAB 4: MANUAL PAYMENTS */}
      {activeTab === 'payments' && (
        <div className="bg-white p-6 rounded-3xl border border-emerald-200 shadow-md">
          <h3 className="font-bold text-emerald-950 text-base pb-3 border-b border-emerald-100">
            {lang === 'fr' ? 'Validation des Paiements Physiques' : 'Manual Physical Payment Approval'}
          </h3>
          <div className="space-y-3 mt-4">
            {agentTenants.map(tn => {
               const rentCount = getMonthsPaidForTenant(tn, payments);
               let startYear = new Date().getFullYear();
               let startMonth = new Date().getMonth();
               if (tn.startDate) {
                 const parts = tn.startDate.split('-');
                 if (parts.length >= 2) {
                   const y = parseInt(parts[0], 10);
                   const m = parseInt(parts[1], 10) - 1;
                   if (!isNaN(y) && !isNaN(m)) {
                     startYear = y;
                     startMonth = m;
                   }
                 }
               }
               const nextDue = new Date(startYear, startMonth + rentCount, 1);
               const nextDueMonth = nextDue.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', { month: 'long', year: 'numeric' });
               const selectedMonths = manualApprovalMonths[tn.id] ?? 1;
               
               return (
                <div key={tn.id} className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-emerald-950 text-sm">{tn.name}</h4>
                      <p className="text-xs font-semibold text-emerald-800">{tn.propertyTitle} · {tn.rentAmount.toLocaleString()} CFA</p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <p className="text-xs text-emerald-600 font-bold">
                          {lang === 'fr' ? 'Prochain mois dû :' : 'Next Due:'} <span className="uppercase text-emerald-900 font-black">{nextDueMonth}</span> · ({rentCount} {lang === 'fr' ? 'mois réglés' : 'months settled'})
                        </p>
                        <button
                          type="button"
                          onClick={() => setEditingTenant(tn)}
                          className="text-[11px] text-emerald-700 hover:text-emerald-950 underline font-bold cursor-pointer flex items-center gap-1"
                          title={lang === 'fr' ? "Modifier la date d'entrée de ce résident" : "Edit move-in date for this resident"}
                        >
                          <Pencil className="w-2.5 h-2.5" />
                          <span>({lang === 'fr' ? 'Entrée :' : 'Entry:'} {tn.startDate})</span>
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedMonths}
                        className="px-2 py-1.5 border border-emerald-300 rounded-lg text-xs font-bold bg-white text-emerald-950"
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setManualApprovalMonths((prev) => ({ ...prev, [tn.id]: val }));
                        }}
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => (
                          <option key={m} value={m}>
                            {m} {lang === 'fr' ? 'mois' : 'months'} ({(tn.rentAmount * m).toLocaleString()} CFA)
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => handleConfirmManualPayment(tn, selectedMonths)}
                        className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black transition-colors cursor-pointer"
                      >
                        {lang === 'fr' ? 'Confirmer' : 'Confirm'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: FINANCES & STATS DEBT TRACKER */}
      {activeTab === 'finances' && (
        <AgencyFinanceTracker
          currentAgent={currentAgent}
          tenants={agentTenants}
          payments={payments}
          properties={agentProperties}
          onConfirmPayment={handleConfirmManualPayment}
          onShowToast={onShowToast}
          onOpenReceipt={onOpenReceipt}
          onEditTenant={(t) => setEditingTenant(t)}
        />
      )}

      {/* TAB 1: TENANTS */}
      {activeTab === 'tenants' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Tenant Provision Form */}
          <div className="bg-white p-6 rounded-3xl border border-emerald-200 shadow-md space-y-5 lg:col-span-1">
            <div className="flex items-center gap-2 pb-3 border-b border-emerald-100">
              <UserPlus className="w-5 h-5 text-emerald-600" />
              <h3 className="font-bold text-emerald-950 text-base">
                {lang === 'fr' ? 'Provisionner un Résident' : 'Provision Resident Tenant'}
              </h3>
            </div>

            <form onSubmit={handleCreateTenant} className="space-y-3.5">
              {/* Tenant Account Code & Password Section */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                <div>
                  <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Code d’Accès Résident' : 'Resident Code'}
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      readOnly
                      value={tenantCode}
                      className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-emerald-300 rounded-lg text-emerald-950 font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setTenantCode(generateTenantCode())}
                      className="p-1.5 bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                    {t('tempPasswordLabel')}
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={tenantProvisionPassword}
                      onChange={(e) => setTenantProvisionPassword(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-emerald-300 rounded-lg text-emerald-950 font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setTenantProvisionPassword(generateTenantPassword())}
                      className="p-1.5 bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Année' : 'Year'}
                  </label>
                  <input
                    type="text"
                    value={leaseYear}
                    onChange={(e) => setLeaseYear(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-emerald-50/30 text-emerald-950 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Porte / Unité #' : 'Door / Unit #'}
                  </label>
                  <input
                    type="text"
                    value={doorNumber}
                    onChange={(e) => setDoorNumber(e.target.value)}
                    placeholder="Porte 1"
                    className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-emerald-50/30 text-emerald-950 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Nom complet du Résident' : 'Resident Full Name'}
                </label>
                <input
                  type="text"
                  required
                  value={tenantName}
                  onChange={(e) => setTenantName(e.target.value)}
                  placeholder="SANOU BLAISE"
                  className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                />
              </div>

              {/* Email removed as requested */}
              {/* <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {t('emailLabel')}
                  </label>
                  <input
                    type="email"
                    required
                    value={tenantEmail}
                    onChange={(e) => setTenantEmail(e.target.value)}
                    placeholder="resident@client.com"
                    className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Téléphone / Contact' : 'Phone / Contact'}
                  </label>
                  <input
                    type="text"
                    value={tenantPhone}
                    onChange={(e) => setTenantPhone(e.target.value)}
                    placeholder="+226 70 55 12 09"
                    className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-emerald-50/30 text-emerald-950 font-bold"
                  />
                </div>
              </div> */}
              <div className="space-y-2.5 p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-900 block">
                  {lang === 'fr' ? '📞 Coordonnées Téléphoniques du Résident' : '📞 Tenant Phone Numbers'}
                </span>

                <div>
                  <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Téléphone Principal (Contact / WhatsApp) *' : 'Primary Phone (Contact / WhatsApp) *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={tenantPhone}
                    onChange={(e) => setTenantPhone(e.target.value)}
                    placeholder="+226 70 55 12 09"
                    className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-white text-emerald-950 font-bold focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                      {lang === 'fr' ? '2ème Téléphone' : 'Second Phone Number'}
                    </label>
                    <input
                      type="text"
                      value={tenantSecondaryPhone}
                      onChange={(e) => setTenantSecondaryPhone(e.target.value)}
                      placeholder="+226 76 00 00 00"
                      className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-white text-emerald-950 font-bold focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                      {lang === 'fr' ? 'Téléphone S.C (Sous-couvert)' : 'Phone Number S.C (Sous-couvert)'}
                    </label>
                    <input
                      type="text"
                      value={tenantScPhone}
                      onChange={(e) => setTenantScPhone(e.target.value)}
                      placeholder="+226 78 00 00 00"
                      className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-white text-emerald-950 font-bold focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-emerald-950">
                    {lang === 'fr' ? 'Propriété Attribuée' : 'Assigned Property Title'}
                  </label>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md font-mono">
                    {agentProperties.length} {lang === 'fr' ? 'enregistrées' : 'registered'}
                  </span>
                </div>
                <select
                  required
                  value={propertyTitle}
                  onChange={(e) => {
                    const sel = e.target.value;
                    setPropertyTitle(sel);
                    const matched = agentProperties.find((p) => p.title === sel);
                    if (matched) {
                      if (matched.units && matched.units.length > 0) {
                        const firstAvail = matched.units.find(u => u.status === 'available') || matched.units[0];
                        setDoorNumber(firstAvail.doorNumber);
                        setRentAmount(firstAvail.price);
                        setMonthlyRpcFee(firstAvail.price);
                      } else {
                        setDoorNumber('Porte 1');
                        setRentAmount(matched.price);
                        setMonthlyRpcFee(matched.price);
                      }
                    }
                  }}
                  className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950 font-bold"
                >
                  {agentProperties.length === 0 ? (
                    <option value="">
                      {lang === 'fr' ? 'Aucune propriété enregistrée' : 'No properties registered yet'}
                    </option>
                  ) : (
                    agentProperties.map((p) => (
                      <option key={p.id} value={p.title}>
                        {p.title} · {p.units?.length ? `${p.units.length} portes` : `${p.price.toLocaleString()} CFA/mois`} ({p.location})
                      </option>
                    ))
                  )}
                </select>
                {agentProperties.length === 0 && (
                  <p className="text-[11px] text-amber-700 font-medium mt-1">
                    {lang === 'fr'
                      ? '⚠️ Veuillez d’abord enregistrer une propriété dans l’onglet "Portefeuille de Propriétés".'
                      : '⚠️ Please first add a property in the "Property Portfolio" tab.'}
                  </p>
                )}
                {(() => {
                  const selectedProp = agentProperties.find((p) => p.title === propertyTitle);
                  const linkedOwner = selectedProp?.landlordId
                    ? agentLandlords.find((l) => l.id === selectedProp.landlordId)
                    : undefined;
                  if (selectedProp) {
                    return (
                      <div className="mt-1.5 flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px]">
                        <span className="font-bold text-emerald-800">
                          {lang === 'fr' ? 'Propriétaire lié :' : 'Linked Owner:'}
                        </span>
                        <span className="font-extrabold text-emerald-950">
                          {linkedOwner ? linkedOwner.name : (lang === 'fr' ? 'Non assigné' : 'Unassigned')}
                        </span>
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* Multi-Door Unit Selection */}
                {(() => {
                  const currentProp = agentProperties.find((p) => p.title === propertyTitle);
                  const units = currentProp?.units || [];
                  const availableUnits = units.filter(u => u.status === 'available');
                  const availableCount = availableUnits.length;
                  if (units.length > 0) {
                    return (
                      <div className="mt-3 p-3.5 bg-emerald-50/80 rounded-2xl border border-emerald-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="block text-xs font-bold text-emerald-950">
                            {lang === 'fr' ? '🚪 Choisir la Porte / Sous-Logement' : '🚪 Select Door / Sub-Unit'}
                          </label>
                          <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                            availableCount > 0 
                              ? 'bg-emerald-200 text-emerald-900 border border-emerald-300' 
                              : 'bg-rose-100 text-rose-800 border border-rose-300'
                          }`}>
                            {availableCount > 0 
                              ? `${availableCount} ${lang === 'fr' ? 'disponibles' : 'available'}` 
                              : (lang === 'fr' ? '0 disponible (Complet)' : '0 available (Full)')
                            }
                          </span>
                        </div>

                        {availableCount === 0 && (
                          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                              {lang === 'fr' 
                                ? `Toutes les ${units.length} portes de cette maison sont occupées par des clients.`
                                : `All ${units.length} doors of this property are currently occupied by residents.`}
                            </span>
                          </div>
                        )}

                        <select
                          value={doorNumber}
                          onChange={(e) => {
                            const selectedDoor = e.target.value;
                            setDoorNumber(selectedDoor);
                            const matchedUnit = units.find((u) => u.doorNumber === selectedDoor || u.doorCode === selectedDoor);
                            if (matchedUnit) {
                              setRentAmount(matchedUnit.price);
                              setMonthlyRpcFee(matchedUnit.price);
                            }
                          }}
                          className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-white text-emerald-950 font-bold focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                        >
                          {availableCount === 0 && (
                            <option value="" disabled>
                              {lang === 'fr' ? '⚠️ Toutes les portes sont déjà louées' : '⚠️ All doors are already occupied'}
                            </option>
                          )}
                          {units.map((u) => {
                            const isRented = u.status === 'rented';
                            return (
                              <option key={u.id} value={u.doorNumber} disabled={isRented} className={isRented ? 'text-neutral-400 bg-neutral-100' : 'text-emerald-950 font-bold'}>
                                {u.doorNumber} ({u.doorCode}) · {u.price.toLocaleString()} CFA/mois {isRented ? (u.tenantName ? ` ❌ [Occupé : ${u.tenantName}]` : (lang === 'fr' ? ' ❌ [Déjà Loué]' : ' ❌ [Rented]')) : (lang === 'fr' ? ' ✅ [Disponible]' : ' ✅ [Available]')}
                              </option>
                            );
                          })}
                        </select>
                        <p className="text-[10px] text-emerald-700">
                          {lang === 'fr'
                            ? 'Le loyer mensuel et la quittance s’ajusteront automatiquement pour cette porte.'
                            : 'Rent and official escrow receipts will automatically link to this door.'}
                        </p>
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>


              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Date d’entrée (Move-in)' : 'Move-in Date'}
                  </label>
                  <input
                    type="date"
                    value={moveInDate}
                    onChange={(e) => setMoveInDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-emerald-50/30 text-emerald-950 font-bold"
                  />
                </div>
              </div>

              {/* Financial Terms & Cautions Section */}
              <div className="space-y-2.5 p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-900 block">
                  {lang === 'fr' ? '💰 Loyer & Cautions de Garantie (RPC)' : '💰 Rent & Caution Deposits (RPC)'}
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                      {lang === 'fr' ? 'Loyer Mensuel (CFA) *' : 'Monthly Rent (CFA) *'}
                    </label>
                    <input
                      type="number"
                      value={monthlyRpcFee}
                      onChange={(e) => setMonthlyRpcFee(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-white text-emerald-950 font-bold font-mono focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                      {lang === 'fr' ? 'Date de collecte de la caution' : 'Caution Collection Date'}
                    </label>
                    <input
                      type="date"
                      value={cautionCollectionDate}
                      onChange={(e) => setCautionCollectionDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-white text-emerald-950 font-bold focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* Caution Loyer */}
                  <div>
                    <label className="block text-[11px] font-bold text-emerald-950 mb-1 flex items-center justify-between">
                      <span>{lang === 'fr' ? 'Caution loyer (CFA)' : 'Rent Caution (CFA)'}</span>
                      <span className="text-[10px] text-emerald-700 font-semibold">{lang === 'fr' ? 'Bail' : 'Lease'}</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={rentCaution || ''}
                      onChange={(e) => setRentCaution(Number(e.target.value))}
                      placeholder="Ex: 70000"
                      className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-white text-emerald-950 font-bold font-mono focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  {/* Caution Eau (ONEA) */}
                  <div>
                    <label className="block text-[11px] font-bold text-emerald-950 mb-1 flex items-center justify-between">
                      <span>{lang === 'fr' ? 'Caution eau (CFA)' : 'Water Caution (CFA)'}</span>
                      <span className="text-[10px] text-sky-700 font-semibold">ONEA</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={oneaCaution || ''}
                      onChange={(e) => setOneaCaution(Number(e.target.value))}
                      placeholder="Ex: 25000"
                      className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-white text-emerald-950 font-bold font-mono focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>



              <button
                type="submit"
                disabled={isSavingTenant}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 mt-2 cursor-pointer"
              >
                {isSavingTenant ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{lang === 'fr' ? 'Enregistrement sur Firebase...' : 'Saving to Firebase Cloud...'}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>{lang === 'fr' ? 'Provisionner le Locataire' : 'Provision & Generate Credentials'}</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Active Tenants List */}
          <div className="bg-white p-6 rounded-3xl border border-emerald-200 shadow-md space-y-4 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-emerald-100">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-emerald-950 text-base">
                  {lang === 'fr' ? 'Locataires Actifs & Codes d’Accès' : 'Active Residents & Security Credentials'}
                </h3>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                  {agentTenants.length} {lang === 'fr' ? 'Résidents' : 'Residents'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleManualCloudRefresh}
                disabled={isRefreshingCloud}
                title={lang === 'fr' ? 'Forcer l’actualisation en direct depuis Firestore' : 'Force live refresh from Firestore'}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-emerald-700 ${isRefreshingCloud ? 'animate-spin' : ''}`} />
                <span>{isRefreshingCloud ? (lang === 'fr' ? 'Synchronisation...' : 'Syncing...') : (lang === 'fr' ? 'Actualiser Cloud' : 'Sync Cloud')}</span>
              </button>
            </div>

            {issuedTenantCreds && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 shadow-xs space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                    <span className="text-xs font-black text-amber-950">
                      {lang === 'fr'
                        ? `Identifiants à usage unique pour ${issuedTenantCreds.name}`
                        : `One-Time Credentials for ${issuedTenantCreds.name}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIssuedTenantCreds(null)}
                    className="p-1 rounded-lg hover:bg-amber-200/60 text-amber-800 cursor-pointer"
                    title={lang === 'fr' ? 'Fermer' : 'Dismiss'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] font-medium text-amber-900">
                  {lang === 'fr'
                    ? 'Copiez ce mot de passe maintenant pour le transmettre au locataire. Pour sa sécurité, seul le hash SHA-256 est stocké dans la base.'
                    : 'Copy this password now to share with the resident. For security, only its SHA-256 hash is stored in the database.'}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-black bg-white px-2.5 py-1 rounded-lg border border-amber-300 text-amber-950">
                    {issuedTenantCreds.tenantCode}
                  </span>
                  <span className="font-mono font-black bg-white px-2.5 py-1 rounded-lg border border-amber-300 text-amber-950">
                    {issuedTenantCreds.plainPassword}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        `${issuedTenantCreds.name}\nCode: ${issuedTenantCreds.tenantCode}\nPassword: ${issuedTenantCreds.plainPassword}`,
                        'issued-tenant-creds'
                      )
                    }
                    className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedCodeId === 'issued-tenant-creds' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>{lang === 'fr' ? 'Copié !' : 'Copied!'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{lang === 'fr' ? 'Copier les accès' : 'Copy Access'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {agentTenants.length === 0 ? (
                <p className="text-xs text-emerald-700 font-medium text-center py-8">
                  {lang === 'fr' ? 'Aucun locataire provisionné pour le moment.' : 'No resident tenants provisioned yet.'}
                </p>
              ) : (
                agentTenants.map((tn) => {
                  const isPassVisible = !!showTenantDirPassword[tn.id];
                  const isCodeCopied = copiedCodeId === `code-${tn.id}`;
                  const isPassCopied = copiedCodeId === `pass-${tn.id}`;
                  return (
                    <div
                      key={tn.id}
                      className="p-4 sm:p-5 rounded-2xl border border-emerald-200 bg-white hover:border-emerald-300 shadow-xs transition-all space-y-3"
                    >
                      {/* Top Row: Resident Info, Door Badge & Action Buttons */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-black text-emerald-950 text-base tracking-tight">{tn.name}</h4>
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 uppercase">
                              {tn.status || 'actif'}
                            </span>
                            {tn.doorNumber && (
                              <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-lg bg-emerald-700 text-white shadow-2xs flex items-center gap-1 font-mono">
                                🚪 {tn.doorNumber}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-bold text-emerald-800 flex flex-wrap items-center gap-1.5">
                            <span className="text-emerald-900 font-extrabold">{tn.propertyTitle}</span>
                            <span className="text-emerald-400">·</span>
                            <span className="text-emerald-700 font-mono">{tn.rentAmount.toLocaleString()} CFA{lang === 'fr' ? '/mois' : '/mo'}</span>
                          </p>

                          {/* Date of Entry (Move-in) & Lease Details with Quick Edit trigger */}
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => setEditingTenant(tn)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100/80 hover:bg-emerald-200 border border-emerald-300 text-emerald-950 text-xs font-bold transition-all cursor-pointer group shadow-2xs"
                              title={lang === 'fr' ? "Cliquer pour modifier la date d’entrée ou les infos du locataire" : "Click to edit move-in date or resident info"}
                            >
                              <Calendar className="w-3.5 h-3.5 text-emerald-700 group-hover:scale-110 transition-transform" />
                              <span>{lang === 'fr' ? "Date d’entrée :" : "Entry Date:"} <span className="font-extrabold underline decoration-emerald-500 underline-offset-2">{tn.startDate || 'YYYY-MM-DD'}</span></span>
                              <Pencil className="w-3 h-3 text-emerald-600 opacity-60 group-hover:opacity-100 ml-0.5" />
                            </button>
                            {tn.endDate && (
                              <span className="text-[11px] text-emerald-700 font-semibold">
                                {lang === 'fr' ? 'Échéance :' : 'Expiry:'} <span className="font-bold">{tn.endDate}</span>
                              </span>
                            )}
                            {tn.year && (
                              <span className="text-[10px] text-emerald-800 font-bold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md font-mono">
                                {tn.year}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-emerald-700 font-medium pt-0.5">
                            <span className="font-bold text-emerald-900">📞 {tn.phone}</span>
                            {tn.secondaryPhone && (
                              <span className="text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                {lang === 'fr' ? '2ème tél :' : '2nd phone:'} <strong className="font-bold">{tn.secondaryPhone}</strong>
                              </span>
                            )}
                            {tn.scPhone && (
                              <span className="text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                S.C : <strong className="font-bold">{tn.scPhone}</strong>
                              </span>
                            )}
                          </div>

                          {(Boolean(tn.rentCaution) || Boolean(tn.oneaCaution)) && (
                            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                              {Boolean(tn.rentCaution) && (
                                <span className="bg-emerald-100/80 text-emerald-950 font-bold px-2 py-0.5 rounded-lg border border-emerald-300 font-mono">
                                  🛡️ {lang === 'fr' ? 'Caution Loyer :' : 'Rent Caution:'} {Number(tn.rentCaution).toLocaleString()} CFA
                                </span>
                              )}
                              {Boolean(tn.oneaCaution) && (
                                <span className="bg-sky-100/80 text-sky-950 font-bold px-2 py-0.5 rounded-lg border border-sky-300 font-mono">
                                  💧 {lang === 'fr' ? 'Caution ONEA :' : 'ONEA Caution:'} {Number(tn.oneaCaution).toLocaleString()} CFA
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Top Right Quick Actions */}
                        <div className="flex items-center gap-2 shrink-0">
                          {/* EDIT RESIDENT BUTTON */}
                          <button
                            onClick={() => setEditingTenant(tn)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border border-emerald-300 font-extrabold text-xs transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
                            title={lang === 'fr' ? "Modifier les informations et la date d'entrée de ce locataire" : "Edit resident info & move-in date"}
                          >
                            <Pencil className="w-3.5 h-3.5 text-emerald-700" />
                            <span>{lang === 'fr' ? 'Modifier' : 'Edit'}</span>
                          </button>

                          {onLoginAsTenant && (
                            <button
                              onClick={() => onLoginAsTenant(tn)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-extrabold text-xs transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                              title={lang === 'fr' ? 'Se connecter directement au portail de ce locataire' : 'Log into this resident portal'}
                            >
                              <KeyRound className="w-3.5 h-3.5 text-emerald-300" />
                              <span>{lang === 'fr' ? 'Accéder au Dashboard' : 'Open Dashboard'}</span>
                              <ExternalLink className="w-3 h-3 opacity-70" />
                            </button>
                          )}
                          <button
                            onClick={() => setTenantToDelete(tn)}
                            className="p-2 bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 rounded-xl transition-colors cursor-pointer"
                            title={lang === 'fr' ? 'Résilier et supprimer ce locataire' : 'Terminate and delete resident'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Credentials Box: Code & Password with Copy Buttons */}
                      <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                        {/* Resident Code */}
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase font-bold text-emerald-800">
                            {lang === 'fr' ? 'Code Client :' : 'Resident Code:'}
                          </span>
                          <span className="font-mono font-black text-emerald-950 bg-white px-2.5 py-1 rounded-lg border border-emerald-300 shadow-2xs tracking-wider">
                            {tn.tenantCode || 'TNT-000000'}
                          </span>
                          <button
                            onClick={() => handleCopy(tn.tenantCode || '', `code-${tn.id}`)}
                            className="p-1.5 rounded-lg bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 transition-colors shadow-2xs flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                            title={lang === 'fr' ? 'Copier le code' : 'Copy code'}
                          >
                            {isCodeCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span className="text-emerald-700 font-bold text-[10px]">{lang === 'fr' ? 'Copié !' : 'Copied!'}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-emerald-700" />
                                <span className="text-[10px]">{lang === 'fr' ? 'Copier' : 'Copy'}</span>
                              </>
                            )}
                          </button>
                        </div>

                        {/* Password */}
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] uppercase font-bold text-emerald-800">
                            {lang === 'fr' ? 'Mot de passe :' : 'Password:'}
                          </span>
                          {isPasswordHashed(tn.tempPassword) ? (
                            <>
                              <span className="inline-flex items-center gap-1 font-bold text-[11px] text-emerald-900 bg-white px-2.5 py-1 rounded-lg border border-emerald-300 shadow-2xs">
                                <Lock className="w-3 h-3 text-emerald-600" />
                                <span>{lang === 'fr' ? 'Chiffré (SHA-256)' : 'Encrypted (SHA-256)'}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleResetTenantPassword(tn)}
                                className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 transition-colors shadow-2xs flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                                title={lang === 'fr' ? 'Générer un nouveau mot de passe' : 'Generate a new password'}
                              >
                                <RefreshCw className="w-3 h-3 text-amber-700" />
                                <span>{lang === 'fr' ? 'Réinitialiser' : 'Reset'}</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <span className="font-mono font-black text-emerald-950 bg-white px-2.5 py-1 rounded-lg border border-emerald-300 shadow-2xs min-w-[90px] text-center">
                                {isPassVisible ? tn.tempPassword : '••••••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setShowTenantDirPassword((prev) => ({
                                    ...prev,
                                    [tn.id]: !prev[tn.id]
                                  }))
                                }
                                className="p-1.5 rounded-lg bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 transition-colors shadow-2xs cursor-pointer"
                                title={isPassVisible ? (lang === 'fr' ? 'Masquer' : 'Hide') : (lang === 'fr' ? 'Afficher' : 'Show')}
                              >
                                {isPassVisible ? (
                                  <EyeOff className="w-3.5 h-3.5 text-emerald-700" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5 text-emerald-700" />
                                )}
                              </button>
                              <button
                                onClick={() => handleCopy(tn.tempPassword || '', `pass-${tn.id}`)}
                                className="p-1.5 rounded-lg bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 transition-colors shadow-2xs flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                                title={lang === 'fr' ? 'Copier le mot de passe' : 'Copy password'}
                              >
                                {isPassCopied ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    <span className="text-emerald-700 font-bold text-[10px]">{lang === 'fr' ? 'Copié !' : 'Copied!'}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5 text-emerald-700" />
                                    <span className="text-[10px]">{lang === 'fr' ? 'Copier' : 'Copy'}</span>
                                  </>
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
          </div>
        </div>
      </div>

        {/* Agency Activity & Audit Stream Widget */}
        {settings.showActivityLog !== false && (
          <ActivityAuditStream
            agentId={currentAgent?.id}
            agents={agents}
            title={lang === 'fr' ? 'Journal d’Audit & Historique Récent des Locataires' : 'Recent Tenant History & Agency Audit Stream'}
            maxItems={20}
          />
        )}
      </div>
    )}

      {/* TAB: STANDALONE TENANT HISTORY & AUDIT LOG */}
      {activeTab === 'history' && (
        <ActivityAuditStream
          agentId={currentAgent?.id}
          agents={agents}
          title={lang === 'fr' ? 'Historique Global & Journal d’Audit Détaillé des Locataires' : 'Complete Tenant History & Detailed Agency Audit Trail'}
        />
      )}

      {/* TAB 2: PROPERTIES */}
      {activeTab === 'properties' && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-emerald-200 shadow-md space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-100">
            <div>
              <h3 className="font-bold text-emerald-950 text-lg">
                {lang === 'fr' ? 'Portefeuille de Propriétés de l’Agence' : 'Agency Property Portfolio'}
              </h3>
              <p className="text-xs text-emerald-800 font-medium">
                {lang === 'fr' ? 'Propriétés enregistrées (Ajout illimité).' : 'Registered properties (Unlimited listings).'}
                {' '}<span className="font-bold text-emerald-900">({agentProperties.length} {lang === 'fr' ? 'propriétés' : 'properties'})</span>
              </p>
            </div>
            <button
              onClick={() => handleOpenNewProperty()}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-2 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Ajouter une Propriété' : 'Add New Property'}</span>
            </button>
          </div>

          {agentProperties.length === 0 ? (
            <div className="text-center py-12 border-2 border-dashed border-emerald-200 rounded-3xl space-y-3">
              <Building2 className="w-10 h-10 text-emerald-400 mx-auto" />
              <p className="text-sm font-bold text-emerald-950">
                {lang === 'fr' ? 'Aucune propriété dans votre portefeuille' : 'No properties in your portfolio yet'}
              </p>
              <p className="text-xs text-emerald-700 max-w-sm mx-auto font-medium">
                {lang === 'fr' ? 'Cliquez sur "+ Ajouter une Propriété" pour publier votre première annonce.' : 'Click "+ Add New Property" to publish your first verified listing.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {agentProperties.map((p) => (
                <div key={p.id} className="bg-white rounded-2xl border border-emerald-200 overflow-hidden shadow-sm flex flex-col justify-between hover:border-emerald-400 transition-all">
                  <div>
                    <div className="h-48 overflow-hidden relative">
                      <img src={p.imageUrl} alt={p.title} className="w-full h-full object-cover" />
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        <span className="bg-emerald-950/80 backdrop-blur-sm text-emerald-300 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
                          {p.type}
                        </span>
                        {(p.mId || p.title.match(/^M\d+/i)) && (
                          <span className="bg-amber-400 text-emerald-950 px-2 py-0.5 rounded-full text-[10px] font-mono font-black shadow-xs">
                            {p.mId || p.title.match(/^M\d+/i)?.[0]}
                          </span>
                        )}
                      </div>

                      <div className="absolute top-2.5 right-2.5">
                        <div className="bg-emerald-950/90 backdrop-blur-sm border border-amber-400/80 rounded-full px-2.5 py-0.5 flex items-center gap-1 shadow-sm" title={lang === 'fr' ? 'Modifier le pourcentage de cette maison' : 'Edit percentage for this house'}>
                          <span className="text-[9px] font-extrabold text-amber-300 uppercase">
                            {lang === 'fr' ? 'Pourcentage' : 'Percentage'}
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={0.5}
                            value={p.managementFeeRate ?? currentAgent.agencySettings?.managementFeeRate ?? 10}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(100, Number(e.target.value)));
                              storageService.saveProperty({
                                ...p,
                                managementFeeRate: val
                              });
                              onShowToast(
                                lang === 'fr'
                                  ? `Pourcentage mis à jour pour ${p.mId || p.title} : ${val}%`
                                  : `Percentage updated for ${p.mId || p.title}: ${val}%`
                              );
                            }}
                            className="w-9 text-[11px] font-black font-mono text-center bg-transparent text-amber-300 focus:outline-none cursor-pointer"
                          />
                          <span className="text-[10px] font-black text-amber-300">%</span>
                        </div>
                      </div>

                      <div className="absolute bottom-2.5 left-2.5">
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                          p.status === 'available' ? 'bg-emerald-500 text-white' :
                          p.status === 'rented' ? 'bg-amber-500 text-white' : 'bg-slate-700 text-white'
                        }`}>
                          {p.status}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 space-y-2.5">
                      <div>
                        <h4 className="font-bold text-emerald-950 text-base leading-snug">{p.title}</h4>
                        <p className="text-xs text-emerald-700 font-medium">{p.location}</p>
                      </div>

                      <div className="flex items-center gap-3 text-xs text-emerald-900 font-semibold pt-1 border-t border-emerald-100">
                        <span>{p.bedrooms} {lang === 'fr' ? 'Chambres' : 'Beds'}</span>
                        <span>·</span>
                        <span>{p.bathrooms} {lang === 'fr' ? 'Bains' : 'Baths'}</span>
                      </div>

                      {p.description && (
                        <p className="text-xs text-emerald-800 line-clamp-2 font-medium">
                          {p.description}
                        </p>
                      )}

                      {/* Multi-Door Units Breakdown */}
                      {p.units && p.units.length > 0 && (
                        <div className="pt-2 border-t border-emerald-100 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-extrabold text-emerald-950 flex items-center gap-1">
                              🚪 {p.units.length} {lang === 'fr' ? 'Portes / Sous-logements' : 'Doors / Sub-Units'}
                            </span>
                            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full font-mono">
                              {p.units.filter(u => u.status === 'available').length} {lang === 'fr' ? 'Dispo' : 'Avail'} · {p.units.filter(u => u.status === 'rented').length} {lang === 'fr' ? 'Louées' : 'Rented'}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => setExpandedPropertyUnits(prev => ({ ...prev, [p.id]: !prev[p.id] }))}
                            className="text-[11px] font-bold text-emerald-700 hover:text-emerald-950 underline underline-offset-2 flex items-center gap-1 cursor-pointer"
                          >
                            {expandedPropertyUnits[p.id]
                              ? (lang === 'fr' ? 'Masquer le détail des portes ▲' : 'Hide doors list ▲')
                              : (lang === 'fr' ? 'Afficher les portes & statuts ▼' : 'Show doors & statuses ▼')}
                          </button>

                          {expandedPropertyUnits[p.id] && (
                            <div className="space-y-1.5 pt-1 animate-in fade-in max-h-40 overflow-y-auto">
                              {p.units.map((u) => (
                                <div key={u.id} className="p-2 rounded-xl bg-emerald-50/60 border border-emerald-200 flex items-center justify-between text-[11px]">
                                  <div className="min-w-0 pr-2">
                                    <span className="font-bold text-emerald-950 block truncate">{u.doorNumber}</span>
                                    <span className="text-emerald-700 font-mono text-[10px]">{u.doorCode} {u.type ? `· ${u.type}` : ''}</span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span className="font-bold text-emerald-900">{u.price.toLocaleString()} CFA</span>
                                    <span className={`px-2 py-0.5 rounded-full font-bold text-[9px] uppercase ${u.status === 'available' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                                      {u.status === 'available' ? (lang === 'fr' ? 'Dispo' : 'Avail') : (u.tenantName ? `${u.tenantName}` : (lang === 'fr' ? 'Loué' : 'Rented'))}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 p-3 bg-emerald-50/50 border-t border-emerald-100">
                    <button
                      onClick={() => {
                        const updatedUnits = (p.units || []).map(u => ({ ...u, status: 'available' as const, tenantId: undefined, tenantName: undefined }));
                        storageService.saveProperty({
                          ...p,
                          status: 'available',
                          units: updatedUnits
                        });
                        onShowToast(lang === 'fr' ? '✅ Propriété libérée et marquée disponible !' : '✅ Property liberated and marked available!');
                      }}
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
                      title={lang === 'fr' ? 'Marquer toutes les portes comme disponibles' : 'Mark all doors as available'}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{lang === 'fr' ? 'Libérer' : 'Liberate'}</span>
                    </button>
                    <button
                      onClick={() => handleEditProperty(p)}
                      className="px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 rounded-xl text-xs font-bold transition-colors flex items-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{lang === 'fr' ? 'Modifier' : 'Edit'}</span>
                    </button>
                    <button
                      onClick={() => handleDeletePropertyItem(p)}
                      className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{lang === 'fr' ? 'Supprimer' : 'Delete'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: AGENCY BRANDING & CUSTOMIZATION SETTINGS */}
      {activeTab === 'settings' && (
        <AgencySettingsPanel
          currentAgent={currentAgent}
          onUpdateAgent={handleUpdateAgent}
          onShowToast={onShowToast}
          lang={lang}
          activeTenantsCount={agentTenants.length}
          propertiesCount={agentProperties.length}
          totalMonthlyRent={totalMonthlyRent}
        />
      )}

      {/* Property Add/Edit Modal */}
      {propertyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/40 backdrop-blur-sm animate-in fade-in overflow-y-auto">
          <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-emerald-300 overflow-hidden my-8">
            <div className="px-6 py-5 bg-emerald-950 text-white flex items-center justify-between border-b border-emerald-800">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-base">
                  {editingPropertyId
                    ? (lang === 'fr' ? 'Modifier la Propriété' : 'Edit Property Listing')
                    : (lang === 'fr' ? 'Ajouter une Nouvelle Propriété' : 'Add New Property Listing')}
                </h3>
              </div>
              <button
                onClick={() => setPropertyModalOpen(false)}
                className="p-1.5 rounded-xl text-emerald-300 hover:text-white hover:bg-emerald-900 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePropertyForm} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-emerald-950">
                    {lang === 'fr' ? 'Titre / Nom de la Propriété' : 'Property Title / Name'}
                  </label>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-900 font-mono text-xs font-black shadow-2xs">
                    <span className="text-[10px] uppercase font-bold text-emerald-700 tracking-wider">
                      {lang === 'fr' ? 'Code Maison Fixe :' : 'Fixed House ID:'}
                    </span>
                    <span className="text-emerald-950 font-extrabold">{propMCode}</span>
                  </span>
                </div>
                <div className="flex rounded-xl shadow-xs overflow-hidden border border-emerald-300 focus-within:ring-2 focus-within:ring-emerald-500 focus-within:border-emerald-500">
                  <span className="inline-flex items-center px-3.5 bg-emerald-900 text-emerald-300 font-mono font-black text-sm tracking-wider select-none border-r border-emerald-800 shrink-0">
                    {propMCode}
                  </span>
                  <input
                    type="text"
                    required
                    value={propTitle}
                    onChange={(e) => setPropTitle(e.target.value)}
                    placeholder={lang === 'fr' ? 'ex: Horizon Sky Penthouse' : 'e.g. Horizon Sky Penthouse'}
                    className="flex-1 px-3.5 py-2.5 text-sm bg-emerald-50/30 text-emerald-950 font-bold focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-emerald-700 font-medium mt-1">
                  {lang === 'fr'
                    ? `Numérotation séquentielle automatique verrouillée : La maison sera enregistrée sous l'identifiant ${propMCode} (${propMCode} - ${propTitle || 'Nom'}).`
                    : `Locked sequential house identification: This property is registered under ${propMCode} (${propMCode} - ${propTitle || 'Title'}).`}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Propriétaire' : 'Landlord'}
                  </label>
                  <select
                    value={landlordId}
                    onChange={(e) => setLandlordId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950 font-medium"
                  >
                    <option value="">{lang === 'fr' ? 'Aucun' : 'None'}</option>
                    {agentLandlords.map(l => (
                      <option key={l.id} value={l.id}>{l.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Type de Bien / Logement' : 'Property & House Type'}
                  </label>
                  <select
                    value={propType}
                    onChange={(e) => setPropType(e.target.value as Property['type'])}
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950 font-bold"
                  >
                    <option value="villa">
                      {lang === 'fr' ? 'Villa Basse (Cour unique / F3, F4, F5)' : 'Villa (Detached Single-Story House)'}
                    </option>
                    <option value="duplex">
                      {lang === 'fr' ? 'Duplex / Villa R+1 ou R+2 (À étage)' : 'Duplex / Multi-Story Villa (R+1 / R+2)'}
                    </option>
                    <option value="apartment">
                      {lang === 'fr' ? 'Appartement (F2, F3, F4 / Immeuble)' : 'Apartment / Flat (F2, F3, F4)'}
                    </option>
                    <option value="celibatorium">
                      {lang === 'fr' ? 'Célibatorium (Cour commune / Chambre-salon)' : 'Célibatorium (Shared Compound Rental)'}
                    </option>
                    <option value="studio">
                      {lang === 'fr' ? 'Studio (Autonome / Kitchenette)' : 'Studio Apartment (Self-Contained)'}
                    </option>
                    <option value="penthouse">
                      {lang === 'fr' ? 'Penthouse / Haut Standing Meublé' : 'Penthouse / Luxury Furnished Suite'}
                    </option>
                    <option value="commercial">
                      {lang === 'fr' ? 'Local Commercial / Magasin / Bureaux' : 'Commercial Space / Shop / Office'}
                    </option>
                    <option value="ecological">
                      {lang === 'fr' ? 'Maison Écologique (Briques BTC / Voûte Nubienne)' : 'Eco-House (Compressed Earth BTC)'}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Statut' : 'Status'}
                  </label>
                  <select
                    value={propStatus}
                    onChange={(e) => setPropStatus(e.target.value as Property['status'])}
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950 font-medium"
                  >
                    <option value="available">{lang === 'fr' ? 'Disponible' : 'Available'}</option>
                    <option value="rented">{lang === 'fr' ? 'Loué' : 'Rented'}</option>
                    <option value="reserved">{lang === 'fr' ? 'Réservé' : 'Reserved'}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Localisation / Ville' : 'Location / Address'}
                  </label>
                  <input
                    type="text"
                    required
                    value={propLocation}
                    onChange={(e) => setPropLocation(e.target.value)}
                    placeholder="e.g. Ouagadougou, Zone du Bois"
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950 font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-emerald-950 mb-1" title={lang === 'fr' ? 'Pourcentage de l’Agence' : 'Agency Percentage'}>
                    {lang === 'fr' ? 'Pourcentage (%)' : 'Percentage (%)'}
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={propManagementFeeRate}
                      onChange={(e) => setPropManagementFeeRate(Number(e.target.value))}
                      className="w-full pl-3 pr-8 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950 font-black"
                    />
                    <span className="absolute right-3 top-2.5 text-xs font-bold text-emerald-700">%</span>
                  </div>
                </div>
              </div>

              {/* Number of Doors / Units Counter */}
              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <label className="block text-xs font-extrabold text-emerald-950">
                      {lang === 'fr' ? '🚪 Nombre de Portes / Logements dans cette Propriété' : '🚪 Number of Doors / Units in this Property'}
                    </label>
                    <p className="text-[11px] text-emerald-800 font-medium">
                      {lang === 'fr'
                        ? 'Chaque porte dispose de son propre loyer mensuel et de ses locataires distincts.'
                        : 'Each door has its own monthly rent and individual tenants.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDoorsCountChange(Math.max(1, totalDoors - 1))}
                      className="w-8 h-8 rounded-lg bg-white border border-emerald-300 font-bold text-emerald-900 flex items-center justify-center hover:bg-emerald-100"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min="1"
                      max="50"
                      value={totalDoors}
                      onChange={(e) => handleDoorsCountChange(parseInt(e.target.value) || 1)}
                      className="w-16 px-2 py-1.5 text-center text-sm font-black border border-emerald-300 rounded-lg bg-white text-emerald-950"
                    />
                    <button
                      type="button"
                      onClick={() => handleDoorsCountChange(Math.min(50, totalDoors + 1))}
                      className="w-8 h-8 rounded-lg bg-white border border-emerald-300 font-bold text-emerald-900 flex items-center justify-center hover:bg-emerald-100"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Sub-Doors Configurator list */}
                {doorsList.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-emerald-200">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-emerald-950 uppercase tracking-wider">
                        {lang === 'fr' ? 'Détail des Portes & Loyers Mensuels :' : 'Doors & Monthly Rent Breakdown:'}
                      </span>
                      {doorsList.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const firstPrice = doorsList[0]?.price || 0;
                            setDoorsList(prev => prev.map(u => ({ ...u, price: firstPrice })));
                            onShowToast(lang === 'fr' ? `Loyer de la Porte 1 (${firstPrice.toLocaleString()} CFA) appliqué à toutes` : `Door 1 rent (${firstPrice.toLocaleString()} CFA) applied to all`);
                          }}
                          className="text-[10px] font-bold text-emerald-700 hover:text-emerald-950 underline cursor-pointer"
                        >
                          {lang === 'fr' ? 'Appliquer le loyer de la Porte 1 à toutes' : 'Apply Door 1 rent to all'}
                        </button>
                      )}
                    </div>

                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {doorsList.map((unit, idx) => (
                        <div key={unit.id || idx} className="p-2.5 bg-white border border-emerald-200 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-2 items-center text-xs">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-emerald-950 text-emerald-300 font-mono font-bold text-[10px] shrink-0">
                              {unit.doorCode || `${propMCode}-P${idx + 1}`}
                            </span>
                            <input
                              type="text"
                              value={unit.doorNumber}
                              onChange={(e) => handleUpdateDoorField(idx, 'doorNumber', e.target.value)}
                              placeholder={`Porte ${idx + 1}`}
                              className="w-full px-2 py-1 text-xs font-bold border border-emerald-300 rounded-lg bg-emerald-50/30 text-emerald-950"
                            />
                          </div>

                          <div>
                            <select
                              value={unit.type || 'Appartement'}
                              onChange={(e) => handleUpdateDoorField(idx, 'type', e.target.value)}
                              className="w-full px-2 py-1 text-xs border border-emerald-300 rounded-lg bg-emerald-50/30 text-emerald-950 font-medium"
                            >
                              <option value="Chambre-salon">{lang === 'fr' ? 'Chambre-salon' : 'Room & Parlor'}</option>
                              <option value="Studio">{lang === 'fr' ? 'Studio' : 'Studio'}</option>
                              <option value="Appartement F2">{lang === 'fr' ? 'Appartement F2' : '2-Room Flat'}</option>
                              <option value="Appartement F3">{lang === 'fr' ? 'Appartement F3' : '3-Room Flat'}</option>
                              <option value="Magasin / Boutique">{lang === 'fr' ? 'Magasin / Boutique' : 'Commercial Shop'}</option>
                              <option value="Villa">{lang === 'fr' ? 'Villa' : 'Villa'}</option>
                            </select>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              value={unit.price}
                              onChange={(e) => handleUpdateDoorField(idx, 'price', Number(e.target.value))}
                              placeholder="Loyer CFA"
                              className="w-full px-2 py-1 text-xs font-bold border border-emerald-300 rounded-lg bg-emerald-50/30 text-emerald-950 text-right"
                            />
                            <span className="text-[10px] font-bold text-emerald-700 shrink-0">CFA</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Télécharger une Photo depuis l’Appareil' : 'Upload Picture from Device'}
                </label>
                <div className="flex items-center gap-3">
                  <label className="flex-1 flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-emerald-300 rounded-2xl bg-emerald-50/50 hover:bg-emerald-100 cursor-pointer text-xs font-bold text-emerald-900 transition-colors">
                    <Upload className="w-4 h-4 text-emerald-700" />
                    <span>{lang === 'fr' ? 'Sélectionner une photo depuis l’appareil...' : 'Choose image file from device...'}</span>
                    <input type="file" accept="image/*" onChange={handlePropertyImageUpload} className="hidden" />
                  </label>
                </div>
                {propImageUrl && (
                  <div className="mt-2 h-32 rounded-xl overflow-hidden border border-emerald-200">
                    <img src={propImageUrl} alt="Preview" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPropertyModalOpen(false)}
                  className="px-4 py-2.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-bold text-xs rounded-xl transition-colors"
                >
                  {lang === 'fr' ? 'Annuler' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-xs transition-colors"
                >
                  {editingPropertyId
                    ? (lang === 'fr' ? 'Mettre à Jour la Propriété' : 'Update Property')
                    : (lang === 'fr' ? 'Publier la Propriété' : 'Publish Property')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Delete Confirmation Modal */}
      {propertyToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full border-2 border-rose-300 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6 text-rose-600" />
              </div>
              <div>
                <h3 className="font-extrabold text-neutral-900 text-base">
                  {lang === 'fr' ? 'Supprimer cette propriété ?' : 'Delete this property?'}
                </h3>
                <p className="text-xs text-neutral-500 font-medium">
                  {lang === 'fr' ? 'Cette action retirera la propriété du catalogue.' : 'This action will remove the property from the catalog.'}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-1">
              <div className="flex items-center gap-2">
                {propertyToDelete.mId && (
                  <span className="bg-amber-400 text-emerald-950 px-2 py-0.5 rounded-full text-[10px] font-mono font-black shadow-xs">
                    {propertyToDelete.mId}
                  </span>
                )}
                <p className="font-bold text-neutral-900 text-sm truncate">{propertyToDelete.title}</p>
              </div>
              <p className="text-xs text-neutral-500 font-medium">
                {propertyToDelete.location} · {propertyToDelete.price.toLocaleString()} CFA{lang === 'fr' ? '/mois' : '/mo'}
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPropertyToDelete(null)}
                className="px-4 py-2.5 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-700 font-bold text-xs transition-colors cursor-pointer"
              >
                {lang === 'fr' ? 'Annuler' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => executeDeleteProperty(propertyToDelete.id)}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow-md transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{lang === 'fr' ? 'Confirmer la Suppression' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App Tenant Delete Confirmation Modal */}
      {tenantToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full border-2 border-rose-300 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6 text-rose-600" />
              </div>
              <div>
                <h3 className="font-extrabold text-neutral-900 text-base">
                  {lang === 'fr' ? 'Résilier & Supprimer ce résident ?' : 'Terminate & Delete Resident?'}
                </h3>
                <p className="text-xs text-neutral-500 font-medium">
                  {lang === 'fr'
                    ? 'Le compte d’accès et le bail seront résiliés, et le logement sera remis au statut disponible.'
                    : 'Access credentials and lease will be cancelled, liberating the unit back to available.'}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-neutral-900 text-sm truncate">{tenantToDelete.name}</p>
                <span className="bg-emerald-100 text-emerald-950 font-mono font-bold text-[10px] px-2 py-0.5 rounded-md border border-emerald-300">
                  {tenantToDelete.tenantCode || 'CODE'}
                </span>
              </div>
              <p className="text-xs text-neutral-600 font-medium">
                {tenantToDelete.propertyTitle} {tenantToDelete.doorNumber ? `· Porte ${tenantToDelete.doorNumber}` : ''}
              </p>
              <p className="text-xs font-bold text-emerald-800">
                {(tenantToDelete.rentAmount || 0).toLocaleString()} CFA{lang === 'fr' ? '/mois' : '/mo'}
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeletingTenant}
                onClick={() => setTenantToDelete(null)}
                className="px-4 py-2.5 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-700 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {lang === 'fr' ? 'Annuler' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isDeletingTenant}
                onClick={() => executeDeleteTenant(tenantToDelete.id)}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow-md transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeletingTenant ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>
                  {isDeletingTenant
                    ? (lang === 'fr' ? 'Suppression...' : 'Deleting...')
                    : (lang === 'fr' ? 'Confirmer la Résiliation' : 'Confirm Deletion')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Resident Tenant Modal */}
      <EditTenantModal
        isOpen={!!editingTenant}
        tenant={editingTenant}
        properties={agentProperties}
        onClose={() => setEditingTenant(null)}
        onSave={handleUpdateTenant}
      />

    </div>
  );
};
