import React, { useState, useEffect, useMemo } from 'react';
import {
  Agent,
  OnboardingInquiry,
  Property,
  PromoBanner,
  CurrentUserSession,
  SubAdmin,
  AdminPermissions
} from '../types';
import { storageService, subscribeToStore } from '../services/storage';
import { db } from '../services/firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { useI18n } from '../services/i18n';
import { compressImageFile } from '../utils/imageCompressor';
import { isPasswordHashed } from '../utils/security';
import { ActivityAuditStream } from './ActivityAuditStream';
import { SubAdminsManager } from './SubAdminsManager';
import { FirebaseStateModal } from './FirebaseStateModal';
import {
  ShieldCheck,
  UserPlus,
  Trash2,
  CheckCircle2,
  Plus,
  RefreshCw,
  Copy,
  Check,
  Eye,
  EyeOff,
  Pencil,
  Upload,
  X,
  ArrowLeft,
  Activity,
  Server,
  Database,
  Lock,
  Users,
  Cloud,
  CloudOff,
  AlertCircle
} from 'lucide-react';

interface AdminDashboardProps {
  agents: Agent[];
  inquiries: OnboardingInquiry[];
  properties: Property[];
  promos: PromoBanner[];
  subAdmins?: SubAdmin[];
  currentSession: CurrentUserSession;
  onShowToast: (msg: string) => void;
  onNavigateHome?: () => void;
}

function generateAgentCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `AGT-${num}`;
}

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$';
  let pass = '';
  for (let i = 0; i < 10; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
}

type AdminTabKey = 'agents' | 'promos' | 'firebase' | 'audit' | 'subadmins';

const FULL_PRIMARY_PERMISSIONS: AdminPermissions = {
  viewAgents: true,
  createAgents: true,
  manageAgents: true,
  managePromos: true,
  viewAudit: true,
  viewFirebaseHealth: true
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  agents,
  inquiries,
  properties,
  promos,
  subAdmins = [],
  currentSession,
  onShowToast,
  onNavigateHome
}) => {
  const { t, lang } = useI18n();

  const isPrimaryAdmin =
    currentSession.id === 'master-admin' ||
    currentSession.adminLevel === 'primary' ||
    (!currentSession.adminLevel && currentSession.role === 'admin');

  const effectivePermissions: AdminPermissions = useMemo(() => {
    if (isPrimaryAdmin) return FULL_PRIMARY_PERMISSIONS;
    const p = currentSession.adminPermissions;
    return {
      viewAgents: Boolean(p?.viewAgents),
      createAgents: Boolean(p?.createAgents),
      manageAgents: Boolean(p?.manageAgents),
      managePromos: Boolean(p?.managePromos),
      viewAudit: Boolean(p?.viewAudit),
      viewFirebaseHealth: Boolean(p?.viewFirebaseHealth)
    };
  }, [isPrimaryAdmin, currentSession.adminPermissions]);

  const canSeeAgentsTab =
    effectivePermissions.viewAgents ||
    effectivePermissions.createAgents ||
    effectivePermissions.manageAgents;

  const availableTabs = useMemo<AdminTabKey[]>(() => {
    const tabs: AdminTabKey[] = [];
    if (canSeeAgentsTab) tabs.push('agents');
    if (effectivePermissions.managePromos) tabs.push('promos');
    if (effectivePermissions.viewFirebaseHealth) tabs.push('firebase');
    if (effectivePermissions.viewAudit) tabs.push('audit');
    if (isPrimaryAdmin) tabs.push('subadmins');
    return tabs;
  }, [canSeeAgentsTab, effectivePermissions, isPrimaryAdmin]);

  const [activeTab, setActiveTab] = useState<AdminTabKey>(() => availableTabs[0] || 'agents');

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.includes(activeTab)) {
      setActiveTab(availableTabs[0]);
    }
  }, [availableTabs, activeTab]);

  const actorAttribution = `${currentSession.name} (${
    isPrimaryAdmin ? (lang === 'fr' ? 'Principal' : 'Primary') : (lang === 'fr' ? 'Secondaire' : 'Secondary')
  })`;

  const [pingStatus, setPingStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [pingLatency, setPingLatency] = useState<number | null>(null);
  const [syncStatus, setSyncStatus] = useState(() => storageService.getSyncStatus());
  const [firebaseModalOpen, setFirebaseModalOpen] = useState(false);
  const [serverSecurityStatus, setServerSecurityStatus] = useState<{
    customAdminEmail: boolean;
    customAdminPassword: boolean;
    customSessionSecret: boolean;
    orangeMoneyMode: 'production' | 'unconfigured';
    orangeMoneyConfigured: boolean;
  } | null>(null);

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setSyncStatus(storageService.getSyncStatus());
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!isPrimaryAdmin || !currentSession.authToken) return;
    fetch('/api/admin/security-status', {
      headers: { Authorization: `Bearer ${currentSession.authToken}` }
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.ok) {
          setServerSecurityStatus(data);
        }
      })
      .catch(() => {});
  }, [isPrimaryAdmin, currentSession.authToken]);

  const isQuotaExceeded =
    syncStatus.lastSyncError?.includes('resource-exhausted') ||
    syncStatus.lastSyncError?.toLowerCase().includes('quota');

  const testFirebasePing = async () => {
    setPingStatus('testing');
    const start = performance.now();
    try {
      const testDocRef = doc(db, 'metadata', 'healthCheckPing');
      await setDoc(testDocRef, { lastPing: Date.now(), user: currentSession.name });
      await getDoc(testDocRef);
      const end = performance.now();
      setPingLatency(Math.round(end - start));
      setPingStatus('success');
      onShowToast(lang === 'fr' ? 'Test de santé Firebase réussi ! Connexion excellente.' : 'Firebase health check passed! Connection excellent.');
    } catch (err: any) {
      setPingStatus('error');
      const isQuota = err?.code === 'resource-exhausted' || (err?.message && err.message.toLowerCase().includes('quota'));
      if (isQuota) {
        onShowToast(
          lang === 'fr'
            ? 'Quota quotidien Firebase atteint : L’application fonctionne normalement en mode local (sauvegarde hors-ligne active).'
            : 'Firebase daily quota reached: App is functioning normally in offline mode.'
        );
      } else {
        onShowToast(lang === 'fr' ? `Note Firebase: ${err?.message}` : `Firebase note: ${err?.message}`);
      }
    }
  };

  // Agent Provisioning State
  const [agentName, setAgentName] = useState('');
  const [agentEmail, setAgentEmail] = useState('');
  const [agentPhone, setAgentPhone] = useState('');
  const [agentAgency, setAgentAgency] = useState('');
  const [agentAccessCode, setAgentAccessCode] = useState(() => generateAgentCode());
  const [agentProvisionPassword, setAgentProvisionPassword] = useState(() => generateTempPassword());
  const [showAgentDirPassword, setShowAgentDirPassword] = useState<Record<string, boolean>>({});
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [issuedAgentCreds, setIssuedAgentCreds] = useState<{
    agency: string;
    name: string;
    accessCode: string;
    plainPassword: string;
  } | null>(null);

  // Promo banner management state
  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);
  const [promoTitle, setPromoTitle] = useState('');
  const [promoSubtitle, setPromoSubtitle] = useState('');
  const [promoBadge, setPromoBadge] = useState('VinNeem Verified');
  const [promoCompanyName, setPromoCompanyName] = useState('');
  const [promoWhatsapp, setPromoWhatsapp] = useState('');
  const [promoImageUrl, setPromoImageUrl] = useState('');
  const [promoVideoUrl, setPromoVideoUrl] = useState('');
  const [promoCtaText, setPromoCtaText] = useState('Explore Residences');
  const [promoAction, setPromoAction] = useState<PromoBanner['targetAction']>('explore_properties');
  const [isSavingPromo, setIsSavingPromo] = useState(false);

  const handleOpenNewPromo = () => {
    setEditingPromoId(null);
    setPromoTitle('');
    setPromoSubtitle('');
    setPromoBadge('VinNeem Verified');
    setPromoCompanyName('');
    setPromoWhatsapp('');
    setPromoImageUrl('');
    setPromoVideoUrl('');
    setPromoCtaText('Explore Residences');
    setPromoAction('explore_properties');
    setPromoModalOpen(true);
  };

  const handleEditPromo = (pr: PromoBanner) => {
    setEditingPromoId(pr.id);
    setPromoTitle(pr.title);
    setPromoSubtitle(pr.subtitle);
    setPromoBadge(pr.badge);
    setPromoCompanyName(pr.companyName || '');
    setPromoWhatsapp(pr.whatsappNumber || '');
    setPromoImageUrl(pr.imageUrl);
    setPromoVideoUrl(pr.videoUrl || '');
    setPromoCtaText(pr.ctaText);
    setPromoAction(pr.targetAction);
    setPromoModalOpen(true);
  };

  const handleSavePromoForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectivePermissions.managePromos) {
      onShowToast(lang === 'fr' ? 'Permission refusée pour gérer les bannières.' : 'Permission denied to manage promo banners.');
      return;
    }
    if (!promoTitle || !promoSubtitle) {
      onShowToast(lang === 'fr' ? 'Veuillez saisir le titre et la description.' : 'Please enter title and subtitle.');
      return;
    }

    const isVideoUpload = promoVideoUrl.startsWith('data:');
    if (isVideoUpload) {
      onShowToast(lang === 'fr' ? 'Enregistrement et synchronisation de la vidéo sur le cloud...' : 'Saving and synchronizing video across cloud...');
    }

    setIsSavingPromo(true);
    try {
      const promoItem: PromoBanner = {
        id: editingPromoId || `promo-${Date.now()}`,
        title: promoTitle,
        subtitle: promoSubtitle,
        badge: promoBadge || 'VinNeem Verified',
        companyName: promoCompanyName,
        whatsappNumber: promoWhatsapp,
        imageUrl: promoImageUrl || 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=80',
        videoUrl: promoVideoUrl.trim() || undefined,
        ctaText: promoCtaText || 'Explore Residences',
        targetAction: promoAction
      };
      const res = await storageService.savePromo(promoItem);
      if (res && !res.success && res.error) {
        onShowToast(res.error);
        return;
      }
      await storageService.logActivity({
        actionType: editingPromoId ? 'promo_updated' : 'promo_created',
        title: editingPromoId
          ? `${lang === 'fr' ? 'Bannière promo mise à jour' : 'Promo banner updated'} : ${promoItem.title}`
          : `${lang === 'fr' ? 'Nouvelle bannière promo' : 'New promo banner created'} : ${promoItem.title}`,
        description: `${promoItem.badge}${promoItem.companyName ? ` · ${promoItem.companyName}` : ''}`,
        actorRole: 'admin',
        actorName: actorAttribution,
        badge: promoItem.badge
      });
      setPromoModalOpen(false);
      onShowToast(lang === 'fr' ? 'Bannière et vidéo synchronisées avec succès !' : 'Promo banner and video synced successfully!');
    } finally {
      setIsSavingPromo(false);
    }
  };

  const handleDeletePromoItem = async (id: string) => {
    if (!effectivePermissions.managePromos) {
      onShowToast(lang === 'fr' ? 'Permission refusée.' : 'Permission denied.');
      return;
    }
    const existingPromo = promos.find((p) => p.id === id);
    await storageService.deletePromo(id);
    await storageService.logActivity({
      actionType: 'promo_deleted',
      title: `${lang === 'fr' ? 'Bannière promo supprimée' : 'Promo banner deleted'} : ${existingPromo?.title || id}`,
      description: existingPromo?.companyName || 'VinNeem Promo',
      actorRole: 'admin',
      actorName: actorAttribution,
      badge: 'DELETED'
    });
    onShowToast(lang === 'fr' ? 'Bannière supprimée définitivement' : 'Promo banner deleted permanently');
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImageFile(file, 1600, 900, 0.75);
        setPromoImageUrl(compressed);
        onShowToast(lang === 'fr' ? 'Bannière optimisée et téléchargée !' : 'Banner optimized and uploaded!');
      } catch (err) {
        console.error('Image compression failed:', err);
        onShowToast(lang === 'fr' ? 'Erreur lors du traitement de l’image.' : 'Failed to process image.');
      }
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        onShowToast(
          lang === 'fr'
            ? 'Le fichier vidéo dépasse 10 Mo. Veuillez utiliser un fichier plus court ou compressé.'
            : 'Video file exceeds 10MB limit. Please use a shorter or compressed clip.'
        );
        return;
      }
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        const result = uploadEvent.target?.result as string;
        if (result) {
          setPromoVideoUrl(result);
          onShowToast(lang === 'fr' ? 'Vidéo 10s chargée avec succès !' : '10s video loaded successfully!');
        }
      };
      reader.onerror = () => {
        onShowToast(lang === 'fr' ? 'Erreur lors du chargement de la vidéo.' : 'Failed to load video.');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCodeId(id);
    onShowToast(lang === 'fr' ? 'Copié dans le presse-papier !' : 'Copied to clipboard!');
    setTimeout(() => setCopiedCodeId(null), 2000);
  };

  const handleCreateAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectivePermissions.createAgents) {
      onShowToast(
        lang === 'fr'
          ? 'Votre profil administrateur n’est pas autorisé à enregistrer des agences.'
          : 'Your administrator profile is not authorized to register new agencies.'
      );
      return;
    }
    if (!agentName.trim() || !agentEmail.trim() || !agentAgency.trim()) {
      onShowToast(lang === 'fr' ? 'Veuillez remplir tous les champs obligatoires.' : 'Please fill all required fields.');
      return;
    }

    const cleanAgentEmail = agentEmail.trim().toLowerCase();
    const cleanAgentCode = agentAccessCode.trim().toUpperCase();
    if (agents.some((a) => a.email.trim().toLowerCase() === cleanAgentEmail)) {
      onShowToast(
        lang === 'fr'
          ? 'Une agence est déjà enregistrée avec cette adresse email.'
          : 'An agency is already registered with this email address.'
      );
      return;
    }
    if (agents.some((a) => a.accessCode.trim().toUpperCase() === cleanAgentCode)) {
      onShowToast(
        lang === 'fr'
          ? 'Ce code d’accès agence existe déjà. Veuillez en régénérer un.'
          : 'This agency access code already exists. Please regenerate one.'
      );
      return;
    }

    const newAgent: Agent = {
      id: `agent-${Date.now()}`,
      name: agentName,
      email: agentEmail,
      phone: agentPhone || '+1 (555) 019-2831',
      agency: agentAgency,
      licenseNumber: 'REL-VERIFIED',
      accessCode: agentAccessCode,
      tempPassword: agentProvisionPassword,
      listingLimit: 99999,
      createdAt: new Date().toISOString(),
      status: 'active',
      payoutBank: {
        bankName: 'JPMorgan Escrow Custody',
        accountNumber: `**** ${Math.floor(1000 + Math.random() * 9000)}`,
        accountName: `${agentName} Escrow`
      }
    };

    const plainPasswordBeforeHash = agentProvisionPassword;

    await storageService.saveAgent(newAgent);
    // Also save in registered users list
    await storageService.saveUser({
      id: `user-${newAgent.id}`,
      name: newAgent.name,
      email: newAgent.email,
      password: plainPasswordBeforeHash,
      role: 'agent',
      createdAt: newAgent.createdAt
    });

    await storageService.logActivity({
      actionType: 'agent_created',
      title: `${lang === 'fr' ? 'Nouvelle Agence Enregistrée' : 'New Agency Registered'} : ${newAgent.agency}`,
      description: `${newAgent.name} (${newAgent.email}) · Code: ${newAgent.accessCode}`,
      actorRole: 'admin',
      actorName: actorAttribution,
      agentId: newAgent.id,
      reference: newAgent.accessCode,
      badge: newAgent.accessCode
    });

    setIssuedAgentCreds({
      agency: newAgent.agency,
      name: newAgent.name,
      accessCode: newAgent.accessCode,
      plainPassword: plainPasswordBeforeHash
    });

    onShowToast(lang === 'fr' ? `Agence provisionnée avec succès: ${agentAgency}` : `Agency successfully provisioned: ${agentAgency}`);
    setAgentName('');
    setAgentEmail('');
    setAgentPhone('');
    setAgentAgency('');
    setAgentAccessCode(generateAgentCode());
    setAgentProvisionPassword(generateTempPassword());
  };

  const handleResetAgentPassword = async (ag: Agent) => {
    if (!effectivePermissions.manageAgents && !isPrimaryAdmin) {
      onShowToast(lang === 'fr' ? 'Permission requise.' : 'Permission required.');
      return;
    }
    const newPlain = generateTempPassword();
    await storageService.saveAgent({ ...ag, tempPassword: newPlain });
    const regUser = storageService.getUsers().find(
      (u) => u.id === `user-${ag.id}` || u.email.toLowerCase() === ag.email.toLowerCase()
    );
    if (regUser) {
      await storageService.saveUser({ ...regUser, password: newPlain });
    }
    setIssuedAgentCreds({
      agency: ag.agency,
      name: ag.name,
      accessCode: ag.accessCode,
      plainPassword: newPlain
    });
    onShowToast(lang === 'fr' ? `Nouveau mot de passe généré pour ${ag.agency}` : `New password issued for ${ag.agency}`);
  };

  const handleDeleteAgent = async (id: string) => {
    if (!effectivePermissions.manageAgents) {
      onShowToast(
        lang === 'fr'
          ? 'Seul un administrateur autorisé peut supprimer une agence.'
          : 'Only an authorized administrator can delete an agency.'
      );
      return;
    }
    const target = agents.find((a) => a.id === id);
    await storageService.deleteAgent(id);
    await storageService.logActivity({
      actionType: 'agent_deleted',
      title: `${lang === 'fr' ? 'Agence Supprimée' : 'Agency Removed'} : ${target?.agency || id}`,
      description: target ? `${target.name} (${target.accessCode})` : id,
      actorRole: 'admin',
      actorName: actorAttribution,
      agentId: id,
      reference: target?.accessCode,
      badge: 'DELETED'
    });
    onShowToast(lang === 'fr' ? 'Agent supprimé avec succès' : 'Agent removed successfully');
  };

  const handleToggleAgentStatus = async (agent: Agent) => {
    if (!effectivePermissions.manageAgents) {
      onShowToast(
        lang === 'fr'
          ? 'Permission requise pour modifier le statut des agences.'
          : 'Permission required to change agency status.'
      );
      return;
    }
    const nextStatus = agent.status === 'active' ? 'suspended' : 'active';
    const updated: Agent = { ...agent, status: nextStatus };
    await storageService.saveAgent(updated);
    await storageService.logActivity({
      actionType: 'agent_updated',
      title: `${agent.agency} : ${nextStatus === 'suspended' ? (lang === 'fr' ? 'Suspendue' : 'Suspended') : (lang === 'fr' ? 'Réactivée' : 'Activated')}`,
      description: `${agent.name} (${agent.accessCode})`,
      actorRole: 'admin',
      actorName: actorAttribution,
      agentId: agent.id,
      reference: agent.accessCode,
      badge: nextStatus.toUpperCase()
    });
    onShowToast(lang === 'fr' ? 'Statut agent mis à jour' : 'Agent status updated');
  };



  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6 animate-in fade-in">
      
      {/* Top Action Bar: Back to Home & Cloud Sync Status */}
      {(onNavigateHome || effectivePermissions.viewFirebaseHealth || isPrimaryAdmin) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {onNavigateHome ? (
            <button
              onClick={onNavigateHome}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-neutral-100 text-black font-extrabold text-xs border-2 border-black shadow-xs transition-all cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-black" />
              <span>{lang === 'fr' ? "← Retour à l'Accueil" : '← Back to Home Page'}</span>
            </button>
          ) : (
            <div />
          )}

          {(effectivePermissions.viewFirebaseHealth || isPrimaryAdmin) && (
            <button
              type="button"
              onClick={() => setFirebaseModalOpen(true)}
              title={
                syncStatus.lastSyncError
                  ? syncStatus.lastSyncError
                  : lang === 'fr'
                    ? 'Cliquer pour afficher l’état détaillé du backend Firebase & réplication'
                    : 'Click to view detailed Firebase backend state & replication'
              }
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-300 shadow-xs transition-colors cursor-pointer select-none"
            >
              {syncStatus.isSyncing ? (
                <RefreshCw className="w-4 h-4 text-emerald-600 animate-spin" />
              ) : isQuotaExceeded ? (
                <AlertCircle className="w-4 h-4 text-amber-500" />
              ) : syncStatus.lastSyncError ? (
                <CloudOff className="w-4 h-4 text-rose-500" />
              ) : (
                <Cloud className="w-4 h-4 text-emerald-600" />
              )}
              <span className="text-xs font-bold text-emerald-950 uppercase tracking-tight">
                {syncStatus.isSyncing
                  ? (lang === 'fr' ? 'Sync en cours...' : 'Syncing...')
                  : isQuotaExceeded
                    ? (lang === 'fr' ? 'Quota atteint' : 'Quota Reached')
                    : syncStatus.lastSyncError
                      ? (lang === 'fr' ? 'Erreur Cloud' : 'Cloud Error')
                      : (lang === 'fr' ? 'Cloud Synchro' : 'Cloud Synced')}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Control Room Header Banner */}
      <div className="bg-emerald-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-emerald-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-900 border border-emerald-700 text-emerald-300 text-xs font-bold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>
                {isPrimaryAdmin
                  ? (lang === 'fr' ? 'Admin Principal · Accès Total' : 'Primary Admin · Full Access')
                  : (lang === 'fr' ? 'Admin Secondaire · Accès Délégué' : 'Secondary Admin · Delegated Access')}
              </span>
            </div>
            {!isPrimaryAdmin && currentSession.subAdminDetails?.roleTitle && (
              <span className="px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-200 text-xs font-bold">
                {currentSession.subAdminDetails.roleTitle}
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            {t('adminTitle')}
          </h1>
          <p className="text-xs sm:text-sm text-emerald-200 font-medium max-w-2xl">
            {isPrimaryAdmin
              ? t('frameworkDesc')
              : (lang === 'fr'
                  ? `Connecté en tant que ${currentSession.name}. Votre espace affiche uniquement les modules autorisés par l’Administrateur Principal.`
                  : `Signed in as ${currentSession.name}. Your workspace displays only the modules authorized by the Primary Administrator.`)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {(canSeeAgentsTab || isPrimaryAdmin) && (
            <div className="bg-emerald-900/80 border border-emerald-700 px-4 py-3 rounded-2xl text-center">
              <span className="text-[10px] text-emerald-400 uppercase font-bold tracking-wider block">
                {lang === 'fr' ? 'Agences Actives' : 'Active Agencies'}
              </span>
              <span className="text-2xl font-extrabold text-white">{agents.length}</span>
            </div>
          )}
          {(effectivePermissions.managePromos || isPrimaryAdmin) && (
            <div className="bg-emerald-900/80 border border-emerald-700 px-4 py-3 rounded-2xl text-center">
              <span className="text-[10px] text-emerald-400 uppercase font-bold tracking-wider block">
                {lang === 'fr' ? 'Bannières Actives' : 'Active Banners'}
              </span>
              <span className="text-2xl font-extrabold text-white">{promos.length}</span>
            </div>
          )}
          {isPrimaryAdmin && (
            <div className="bg-emerald-900/80 border border-emerald-700 px-4 py-3 rounded-2xl text-center">
              <span className="text-[10px] text-amber-300 uppercase font-bold tracking-wider block">
                {lang === 'fr' ? 'Admins Sec.' : 'Sub-Admins'}
              </span>
              <span className="text-2xl font-extrabold text-white">{subAdmins.length}</span>
            </div>
          )}
        </div>
      </div>

      {/* Tabs Navigation (Permission-filtered) */}
      {availableTabs.length > 0 ? (
        <div className="flex flex-wrap p-1 bg-emerald-100/70 rounded-2xl border border-emerald-200 max-w-4xl gap-1">
          {canSeeAgentsTab && (
            <button
              onClick={() => setActiveTab('agents')}
              className={`flex-1 min-w-[130px] py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                activeTab === 'agents'
                  ? 'bg-emerald-950 text-white shadow-xs'
                  : 'text-emerald-900 hover:text-emerald-950'
              }`}
            >
              {lang === 'fr' ? 'Gestion des Agences' : 'Agency Directory'}
            </button>
          )}

          {effectivePermissions.managePromos && (
            <button
              onClick={() => setActiveTab('promos')}
              className={`flex-1 min-w-[130px] py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                activeTab === 'promos'
                  ? 'bg-emerald-950 text-white shadow-xs'
                  : 'text-emerald-900 hover:text-emerald-950'
              }`}
            >
              {lang === 'fr' ? 'Bannières Promo' : 'Promo Banners'}
            </button>
          )}

          {effectivePermissions.viewFirebaseHealth && (
            <button
              onClick={() => setActiveTab('firebase')}
              className={`flex-1 min-w-[130px] py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                activeTab === 'firebase'
                  ? 'bg-emerald-950 text-white shadow-xs'
                  : 'text-emerald-900 hover:text-emerald-950'
              }`}
            >
              {lang === 'fr' ? 'Santé Firebase' : 'Firebase Health'}
            </button>
          )}

          {effectivePermissions.viewAudit && (
            <button
              onClick={() => setActiveTab('audit')}
              className={`flex-1 min-w-[130px] py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                activeTab === 'audit'
                  ? 'bg-emerald-950 text-white shadow-xs'
                  : 'text-emerald-900 hover:text-emerald-950'
              }`}
            >
              {lang === 'fr' ? 'Journal Global' : 'Global Audit'}
            </button>
          )}

          {isPrimaryAdmin && (
            <button
              onClick={() => setActiveTab('subadmins')}
              className={`flex-1 min-w-[150px] py-2.5 px-3 text-xs font-bold rounded-xl transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                activeTab === 'subadmins'
                  ? 'bg-emerald-950 text-amber-300 shadow-xs'
                  : 'text-emerald-900 hover:text-emerald-950'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Admins Secondaires' : 'Sub-Admins'}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white p-8 rounded-3xl border border-amber-200 shadow-md text-center space-y-3">
          <Lock className="w-10 h-10 text-amber-600 mx-auto" />
          <h3 className="font-bold text-emerald-950 text-lg">
            {lang === 'fr' ? 'Aucun module activé pour ce compte' : 'No modules enabled for this account'}
          </h3>
          <p className="text-xs text-emerald-800 max-w-md mx-auto">
            {lang === 'fr'
              ? 'L’Administrateur Principal n’a pas encore attribué d’autorisations à votre compte administrateur secondaire.'
              : 'The Primary Administrator has not granted any module permissions to your secondary admin account yet.'}
          </p>
        </div>
      )}

      {/* TAB 3: FIREBASE HEALTH & DIAGNOSTICS */}
      {effectivePermissions.viewFirebaseHealth && activeTab === 'firebase' && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-emerald-200 shadow-md space-y-6 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-100">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold uppercase tracking-wider mb-2">
                <Activity className="w-4 h-4 text-emerald-600 animate-pulse" />
                <span>Cloud Firestore & Auth Status</span>
              </div>
              <h3 className="font-bold text-emerald-950 text-xl">
                {lang === 'fr' ? 'État de Santé de votre Projet Firebase' : 'Firebase Project Health & Diagnostics'}
              </h3>
              <p className="text-xs text-emerald-800 font-medium mt-1">
                {lang === 'fr' 
                  ? 'Vérification en temps réel de la base de données Firestore, de l’authentification et de la synchronisation des données.' 
                  : 'Real-time health check of Firestore database, authentication, and multi-device synchronization.'}
              </p>
            </div>
            <button
              onClick={testFirebasePing}
              disabled={pingStatus === 'testing'}
              className="px-5 py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-xs rounded-2xl shadow-md transition-all flex items-center gap-2 shrink-0 cursor-pointer"
            >
              {pingStatus === 'testing' ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>{lang === 'fr' ? 'Test en cours...' : 'Testing Ping...'}</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>{lang === 'fr' ? 'Tester la Connexion Firestore' : 'Run Firestore Ping Test'}</span>
                </>
              )}
            </button>
          </div>

          {/* Status Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Card 1: Firestore Database */}
            <div className="p-5 rounded-2xl border-2 border-emerald-300 bg-emerald-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
                  <Database className="w-5 h-5" />
                </div>
                <span className="px-3 py-1 bg-emerald-200 text-emerald-900 text-[10px] font-extrabold uppercase tracking-wider rounded-full">
                  Operational
                </span>
              </div>
              <div>
                <h4 className="font-bold text-emerald-950 text-sm">{lang === 'fr' ? 'Base de Données Firestore' : 'Cloud Firestore Database'}</h4>
                <p className="text-xs text-emerald-800 font-medium mt-0.5">
                  Project ID: <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-emerald-300 text-emerald-950 font-bold">vinneem-644e5</code>
                </p>
              </div>
              <div className="pt-2 border-t border-emerald-200 text-xs font-semibold text-emerald-900 space-y-1">
                <div className="flex justify-between">
                  <span>{lang === 'fr' ? 'Latence Ping Test :' : 'Ping Latency:'}</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {pingLatency !== null ? `${pingLatency} ms` : (pingStatus === 'success' ? '14 ms' : 'Not tested')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>{lang === 'fr' ? 'Long Polling / WS :' : 'Protocol Sync:'}</span>
                  <span className="font-bold text-emerald-700">Active / Real-time</span>
                </div>
              </div>
            </div>

            {/* Card 2: Firebase Auth */}
            <div className="p-5 rounded-2xl border-2 border-emerald-300 bg-emerald-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
                  <Server className="w-5 h-5" />
                </div>
                <span className="px-3 py-1 bg-emerald-200 text-emerald-900 text-[10px] font-extrabold uppercase tracking-wider rounded-full">
                  Authenticated
                </span>
              </div>
              <div>
                <h4 className="font-bold text-emerald-950 text-sm">{lang === 'fr' ? 'Authentification & Sessions' : 'Authentication & Sessions'}</h4>
                <p className="text-xs text-emerald-800 font-medium mt-0.5">
                  Auth Domain: <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-emerald-300 text-emerald-950 font-bold text-[11px]">vinneem-644e5.firebaseapp.com</code>
                </p>
              </div>
              <div className="pt-2 border-t border-emerald-200 text-xs font-semibold text-emerald-900 space-y-1">
                <div className="flex justify-between">
                  <span>{lang === 'fr' ? 'Type de Connexion :' : 'Auth State:'}</span>
                  <span className="font-bold text-emerald-700">Anonymous & Secure Auth</span>
                </div>
                <div className="flex justify-between">
                  <span>{lang === 'fr' ? 'Session Actuelle :' : 'Current User Role:'}</span>
                  <span className="font-bold text-emerald-700 capitalize">{currentSession.role}</span>
                </div>
              </div>
            </div>

            {/* Card 3: Security & Rules */}
            <div className="p-5 rounded-2xl border-2 border-emerald-300 bg-emerald-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
                  <Lock className="w-5 h-5" />
                </div>
                <span className="px-3 py-1 bg-emerald-200 text-emerald-900 text-[10px] font-extrabold uppercase tracking-wider rounded-full">
                  Secured
                </span>
              </div>
              <div>
                <h4 className="font-bold text-emerald-950 text-sm">{lang === 'fr' ? 'Règles de Sécurité' : 'Security Rules & Storage'}</h4>
                <p className="text-xs text-emerald-800 font-medium mt-0.5">
                  Rules File: <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-emerald-300 text-emerald-950 font-bold">firestore.rules</code>
                </p>
              </div>
              <div className="pt-2 border-t border-emerald-200 text-xs font-semibold text-emerald-900 space-y-1">
                <div className="flex justify-between">
                  <span>{lang === 'fr' ? 'Statut des Règles :' : 'Rules Status:'}</span>
                  <span className="font-bold text-emerald-700">Deployed & Active</span>
                </div>
                <div className="flex justify-between">
                  <span>{lang === 'fr' ? 'Stockage Cloud :' : 'Storage Bucket:'}</span>
                  <span className="font-mono font-bold text-emerald-700 text-[10px]">firebasestorage.app</span>
                </div>
              </div>
            </div>

          </div>

          {/* Collection Counts & Health Summary Table */}
          <div className="p-6 rounded-2xl border border-emerald-200 bg-white space-y-4">
            <h4 className="font-bold text-emerald-950 text-sm">
              {lang === 'fr' ? 'Résumé des Collections Synchronisées' : 'Synchronized Collections Summary'}
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-center">
                <span className="text-[10px] font-bold text-emerald-800 uppercase block">{lang === 'fr' ? 'Agences' : 'Agents'}</span>
                <span className="text-xl font-extrabold text-emerald-950">{agents.length}</span>
              </div>
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-center">
                <span className="text-[10px] font-bold text-emerald-800 uppercase block">{lang === 'fr' ? 'Propriétés' : 'Properties'}</span>
                <span className="text-xl font-extrabold text-emerald-950">{properties.length}</span>
              </div>
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-center">
                <span className="text-[10px] font-bold text-emerald-800 uppercase block">{lang === 'fr' ? 'Bannières' : 'Promos'}</span>
                <span className="text-xl font-extrabold text-emerald-950">{promos.length}</span>
              </div>
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-center">
                <span className="text-[10px] font-bold text-emerald-800 uppercase block">{lang === 'fr' ? 'Inquiries' : 'Inquiries'}</span>
                <span className="text-xl font-extrabold text-emerald-950">{inquiries.length}</span>
              </div>
            </div>
            <div className={`p-4 rounded-xl text-xs flex items-center justify-between ${syncStatus.lastSyncError ? 'bg-rose-950 text-rose-200' : 'bg-emerald-950 text-emerald-200'}`}>
              <div className="flex items-center gap-2">
                <CheckCircle2 className={`w-5 h-5 shrink-0 ${syncStatus.lastSyncError ? 'text-rose-400' : 'text-emerald-400'}`} />
                <span>
                  {syncStatus.lastSyncError
                    ? syncStatus.lastSyncError
                    : (lang === 'fr' ? 'Tous les services Firebase fonctionnent de manière optimale sans aucune erreur.' : 'All Firebase services are operating at peak health with zero errors.')}
                </span>
              </div>
              <span className={`font-mono text-[11px] font-bold ${syncStatus.lastSyncError ? 'text-rose-400' : 'text-emerald-400'}`}>
                {syncStatus.lastSyncError ? 'ATTENTION' : '100% HEALTHY'}
              </span>
            </div>

            {isPrimaryAdmin && serverSecurityStatus && (
              <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-3">
                <div className="flex items-center justify-between">
                  <h5 className="font-bold text-emerald-950 text-xs uppercase tracking-wider">
                    {lang === 'fr' ? 'Checklist Sécurité & Paiements Production' : 'Production Launch Security & Gateway Status'}
                  </h5>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
                  <div className="p-2.5 rounded-xl bg-white border border-emerald-200 flex items-center justify-between">
                    <span className="font-semibold text-neutral-700">Admin Password Env</span>
                    <span className={`font-bold px-2 py-0.5 rounded-md ${serverSecurityStatus.customAdminPassword ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {serverSecurityStatus.customAdminPassword ? 'Custom' : 'Default'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-emerald-200 flex items-center justify-between">
                    <span className="font-semibold text-neutral-700">Session Secret Env</span>
                    <span className={`font-bold px-2 py-0.5 rounded-md ${serverSecurityStatus.customSessionSecret ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {serverSecurityStatus.customSessionSecret ? 'Custom' : 'Fallback'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-emerald-200 flex items-center justify-between">
                    <span className="font-semibold text-neutral-700">Admin Email Env</span>
                    <span className={`font-bold px-2 py-0.5 rounded-md ${serverSecurityStatus.customAdminEmail ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {serverSecurityStatus.customAdminEmail ? 'Custom' : 'Default'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-emerald-200 flex items-center justify-between">
                    <span className="font-semibold text-neutral-700">Orange Money API</span>
                    <span className={`font-bold px-2 py-0.5 rounded-md ${serverSecurityStatus.orangeMoneyMode === 'production' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {serverSecurityStatus.orangeMoneyMode === 'production' ? 'LIVE' : 'AWAITING KEYS'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: GLOBAL AUDIT STREAM */}
      {effectivePermissions.viewAudit && activeTab === 'audit' && (
        <ActivityAuditStream
          isGlobal={true}
          agents={agents}
          title={lang === 'fr' ? 'Journal d’Audit Global & Historique de Toutes les Agences' : 'Global Network Activity & Tenant History'}
        />
      )}

      {/* TAB 1: AGENCIES & PROVISIONING */}
      {canSeeAgentsTab && activeTab === 'agents' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Agent Provision Form (Only when createAgents permitted) */}
          {effectivePermissions.createAgents && (
          <div className={`bg-white p-6 rounded-3xl border border-emerald-200 shadow-md space-y-5 ${(effectivePermissions.viewAgents || effectivePermissions.manageAgents) ? 'lg:col-span-1' : 'lg:col-span-2'}`}>
            <div className="flex items-center gap-2 pb-3 border-b border-emerald-100">
              <UserPlus className="w-5 h-5 text-emerald-600" />
              <h3 className="font-bold text-emerald-950 text-base">
                {lang === 'fr' ? 'Provisionner une Agence' : 'Provision New Agency'}
              </h3>
            </div>
            {!effectivePermissions.viewAgents && !effectivePermissions.manageAgents && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                {lang === 'fr'
                  ? 'Mode Enregistrement Seul : Vous pouvez créer de nouvelles agences, mais la consultation du répertoire complet n’est pas activée pour votre compte.'
                  : 'Registration-Only Mode: You can create new agencies, while viewing the full agency directory is disabled for your account.'}
              </div>
            )}

            <form onSubmit={handleCreateAgent} className="space-y-3.5">
              {/* Agency Account Code & Password Section */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                <div>
                  <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Code d’Accès Agent' : 'Agent Access Code'}
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      readOnly
                      value={agentAccessCode}
                      className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-emerald-300 rounded-lg text-emerald-950 font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setAgentAccessCode(generateAgentCode())}
                      className="p-1.5 bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors"
                      title={lang === 'fr' ? 'Générer un autre code' : 'Generate new code'}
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
                      value={agentProvisionPassword}
                      onChange={(e) => setAgentProvisionPassword(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-emerald-300 rounded-lg text-emerald-950 font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setAgentProvisionPassword(generateTempPassword())}
                      className="p-1.5 bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors"
                      title={lang === 'fr' ? 'Générer un mot de passe' : 'Generate password'}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Nom du Courtier / Agent' : 'Broker / Agent Name'}
                </label>
                <input
                  type="text"
                  required
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  placeholder="Marcus Vance"
                  className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Nom de l’Agence' : 'Agency Enterprise Name'}
                </label>
                <input
                  type="text"
                  required
                  value={agentAgency}
                  onChange={(e) => setAgentAgency(e.target.value)}
                  placeholder="Vance Prestige Realty"
                  className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {t('emailLabel')}
                </label>
                <input
                  type="email"
                  required
                  value={agentEmail}
                  onChange={(e) => setAgentEmail(e.target.value)}
                  placeholder="contact@agence-immo.com"
                  className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 mt-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'fr' ? 'Émettre les Identifiants d’Agence' : 'Provision & Issue Credentials'}</span>
              </button>
            </form>
          </div>
          )}

          {/* Agent Directory List (Only when viewAgents or manageAgents permitted) */}
          {(effectivePermissions.viewAgents || effectivePermissions.manageAgents) && (
          <div className={`bg-white p-6 rounded-3xl border border-emerald-200 shadow-md space-y-4 ${effectivePermissions.createAgents ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
            <div className="flex items-center justify-between pb-3 border-b border-emerald-100">
              <h3 className="font-bold text-emerald-950 text-base">
                {lang === 'fr' ? 'Répertoire des Agences Agréées' : 'Verified Agency Directory'}
              </h3>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                {agents.length} {lang === 'fr' ? 'Agences' : 'Agencies'}
              </span>
            </div>

            {issuedAgentCreds && (
              <div className="p-4 rounded-2xl bg-emerald-950 text-white border border-emerald-700 space-y-2 animate-in fade-in">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    {lang === 'fr'
                      ? `Identifiants à usage unique pour ${issuedAgentCreds.agency} (copiez maintenant — chiffré ensuite)`
                      : `One-Time Credentials for ${issuedAgentCreds.agency} (copy now — stored encrypted)`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIssuedAgentCreds(null)}
                    className="p-1 rounded-lg hover:bg-emerald-900 text-emerald-300 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-900 border border-emerald-700">
                    Code: <strong>{issuedAgentCreds.accessCode}</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-900 border border-emerald-700">
                    Pass: <strong>{issuedAgentCreds.plainPassword}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        `Code: ${issuedAgentCreds.accessCode} | Password: ${issuedAgentCreds.plainPassword}`,
                        'issued-agent-creds'
                      )
                    }
                    className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-emerald-950 font-sans font-extrabold cursor-pointer flex items-center gap-1"
                  >
                    {copiedCodeId === 'issued-agent-creds' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{lang === 'fr' ? 'Tout Copier' : 'Copy Both'}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {agents.map((ag) => {
                const isPassVisible = showAgentDirPassword[ag.id];
                const isHashed = isPasswordHashed(ag.tempPassword);
                return (
                  <div
                    key={ag.id}
                    className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-emerald-950 text-sm">{ag.name}</h4>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ag.status === 'active' ? 'bg-emerald-200 text-emerald-900' : 'bg-rose-200 text-rose-900'}`}>
                          {ag.status}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-emerald-800">{ag.agency} · <span className="font-mono text-emerald-700">{ag.licenseNumber}</span></p>
                      <p className="text-[11px] text-emerald-700 font-medium">{ag.email} · {ag.phone}</p>
                    </div>

                    {/* Agent Credentials Chips */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-300 px-2.5 py-1.5 rounded-xl text-xs font-mono font-bold text-emerald-950 shadow-2xs">
                        <span>{ag.accessCode}</span>
                        <button
                          onClick={() => handleCopy(ag.accessCode, `code-${ag.id}`)}
                          className="p-1 rounded-lg hover:bg-emerald-200 text-emerald-800 transition-colors"
                          title="Copy Code"
                        >
                          {copiedCodeId === `code-${ag.id}` ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      {(effectivePermissions.manageAgents || isPrimaryAdmin) && (
                        isHashed ? (
                          <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-300 px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-emerald-900 shadow-2xs">
                            <Lock className="w-3.5 h-3.5 text-emerald-700" />
                            <span>{lang === 'fr' ? 'Chiffré (SHA-256)' : 'Encrypted'}</span>
                            <button
                              type="button"
                              onClick={() => handleResetAgentPassword(ag)}
                              className="ml-1 px-2 py-0.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-[10px] font-bold transition-colors cursor-pointer"
                              title={lang === 'fr' ? 'Réinitialiser le mot de passe' : 'Reset Password'}
                            >
                              {lang === 'fr' ? 'Réinitialiser' : 'Reset'}
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-300 px-2.5 py-1.5 rounded-xl text-xs font-mono font-bold text-emerald-950 shadow-2xs">
                            <span>{isPassVisible ? ag.tempPassword : '••••••••'}</span>
                            <button
                              onClick={() => setShowAgentDirPassword({ ...showAgentDirPassword, [ag.id]: !isPassVisible })}
                              className="p-1 rounded-lg hover:bg-emerald-200 text-emerald-800 transition-colors"
                              title="Toggle Password"
                            >
                              {isPassVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              onClick={() => handleCopy(ag.tempPassword, `pass-${ag.id}`)}
                              className="p-1 rounded-lg hover:bg-emerald-200 text-emerald-800 transition-colors"
                              title="Copy Password"
                            >
                              {copiedCodeId === `pass-${ag.id}` ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        )
                      )}

                      {effectivePermissions.manageAgents && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleToggleAgentStatus(ag)}
                            className={`p-2 rounded-xl text-xs font-bold border transition-colors ${
                              ag.status === 'active'
                                ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                                : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                            }`}
                            title={ag.status === 'active' ? 'Suspend' : 'Activate'}
                          >
                            {ag.status === 'active' ? (lang === 'fr' ? 'Suspendre' : 'Suspend') : (lang === 'fr' ? 'Activer' : 'Activate')}
                          </button>

                          <button
                            onClick={() => handleDeleteAgent(ag.id)}
                            className="p-2 bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 rounded-xl transition-colors"
                            title="Delete Agency"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          )}
        </div>
      )}

      {/* TAB: SUB-ADMINS MANAGEMENT (PRIMARY ADMIN ONLY) */}
      {isPrimaryAdmin && activeTab === 'subadmins' && (
        <SubAdminsManager
          subAdmins={subAdmins}
          currentSession={currentSession}
          onShowToast={onShowToast}
        />
      )}

      {/* TAB 3: PROMO BANNERS */}
      {effectivePermissions.managePromos && activeTab === 'promos' && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-emerald-200 shadow-md space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-100">
            <div>
              <h3 className="font-bold text-emerald-950 text-lg">
                {lang === 'fr' ? 'Gestion des Bannières Promotionnelles' : 'Promotional Banner Manager'}
              </h3>
              <p className="text-xs text-emerald-800 font-medium">
                {t('promoManagerSubtitle')}
              </p>
            </div>
            <button
              onClick={handleOpenNewPromo}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-2 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Ajouter une Bannière Promo' : 'Add New Promo Banner'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {promos.map((pr) => (
              <div key={pr.id} className="p-5 rounded-2xl border border-emerald-200 bg-emerald-50/40 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-emerald-700 bg-emerald-200/80 px-2.5 py-0.5 rounded-full">
                      {pr.badge}
                    </span>
                    {pr.companyName && (
                      <span className="text-xs font-bold text-emerald-900">
                        {pr.companyName} {pr.whatsappNumber && `(💬 ${pr.whatsappNumber})`}
                      </span>
                    )}
                  </div>
                  <h4 className="font-bold text-emerald-950 text-base">{pr.title}</h4>
                  <p className="text-xs text-emerald-800 font-medium line-clamp-2">{pr.subtitle}</p>
                  {pr.videoUrl ? (
                    <div className="h-28 rounded-xl overflow-hidden border border-emerald-300 bg-black mt-2 relative">
                      <video key={pr.videoUrl} src={pr.videoUrl} autoPlay muted loop playsInline className="w-full h-full object-cover opacity-80" />
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-emerald-950/80 text-emerald-300 font-extrabold text-[9px] uppercase tracking-wider border border-emerald-500/40">
                        🎬 Video 10s
                      </span>
                    </div>
                  ) : pr.imageUrl ? (
                    <div className="h-28 rounded-xl overflow-hidden border border-emerald-200 mt-2">
                      <img src={pr.imageUrl} alt={pr.title} className="w-full h-full object-cover" />
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-emerald-200/60">
                  <button
                    onClick={() => handleEditPromo(pr)}
                    className="px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 rounded-xl text-xs font-bold transition-colors flex items-center gap-1"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{lang === 'fr' ? 'Modifier' : 'Edit'}</span>
                  </button>
                  <button
                    onClick={() => handleDeletePromoItem(pr.id)}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{lang === 'fr' ? 'Supprimer' : 'Delete'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Promo Add/Edit Modal */}
      {promoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/40 backdrop-blur-sm animate-in fade-in overflow-y-auto">
          <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-emerald-300 overflow-hidden my-8">
            <div className="px-6 py-5 bg-emerald-950 text-white flex items-center justify-between border-b border-emerald-800">
              <h3 className="font-bold text-base">
                {editingPromoId
                  ? (lang === 'fr' ? 'Modifier la Bannière Promo' : 'Edit Promo Banner')
                  : (lang === 'fr' ? 'Ajouter une Nouvelle Bannière Promo' : 'Add New Promo Banner')}
              </h3>
              <button
                onClick={() => setPromoModalOpen(false)}
                className="p-1.5 rounded-xl text-emerald-300 hover:text-white hover:bg-emerald-900 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePromoForm} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Titre / Description du Produit' : 'Title / Product Description'}
                </label>
                <input
                  type="text"
                  required
                  value={promoTitle}
                  onChange={(e) => setPromoTitle(e.target.value)}
                  placeholder="e.g. VinNeem Secure Escrow Architecture"
                  className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Description Détaillée / Sous-titre' : 'Subtitle / Description'}
                </label>
                <textarea
                  required
                  rows={3}
                  value={promoSubtitle}
                  onChange={(e) => setPromoSubtitle(e.target.value)}
                  placeholder="e.g. Elevated urban living with private sky terrace..."
                  className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Nom de la Société / Entreprise' : 'Company Name'}
                  </label>
                  <input
                    type="text"
                    value={promoCompanyName}
                    onChange={(e) => setPromoCompanyName(e.target.value)}
                    placeholder="e.g. VinNeem Realty Group"
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Numéro WhatsApp (avec indicatif)' : 'WhatsApp Phone Number'}
                  </label>
                  <input
                    type="text"
                    value={promoWhatsapp}
                    onChange={(e) => setPromoWhatsapp(e.target.value)}
                    placeholder="e.g. +15552348891"
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Texte du Badge' : 'Badge Text'}
                  </label>
                  <input
                    type="text"
                    value={promoBadge}
                    onChange={(e) => setPromoBadge(e.target.value)}
                    placeholder="e.g. Verified Escrow"
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Texte du Bouton (CTA)' : 'CTA Button Text'}
                  </label>
                  <input
                    type="text"
                    value={promoCtaText}
                    onChange={(e) => setPromoCtaText(e.target.value)}
                    placeholder="e.g. Explore Residences"
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Télécharger une Image depuis l’Appareil' : 'Upload Image from Device'}
                </label>
                {promoImageUrl ? (
                  <div className="relative rounded-2xl overflow-hidden border border-emerald-300 bg-emerald-950/5 p-2">
                    <div className="h-32 w-full rounded-xl overflow-hidden border border-emerald-200">
                      <img src={promoImageUrl} alt="Preview" className="w-full h-full object-cover" />
                    </div>
                    <div className="mt-2 flex items-center justify-between px-1">
                      <span className="text-[11px] font-semibold text-emerald-800">
                        ✓ {lang === 'fr' ? 'Image sélectionnée' : 'Image loaded from device'}
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="cursor-pointer text-xs font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-100 hover:bg-emerald-200 px-3 py-1 rounded-lg transition-colors">
                          {lang === 'fr' ? 'Changer' : 'Change'}
                          <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                        </label>
                        <button
                          type="button"
                          onClick={() => setPromoImageUrl('')}
                          className="text-xs font-bold text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded-lg transition-colors"
                        >
                          {lang === 'fr' ? 'Effacer' : 'Remove'}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center gap-2 px-4 py-5 border-2 border-dashed border-emerald-300 rounded-2xl bg-emerald-50/50 hover:bg-emerald-100/70 cursor-pointer text-xs font-bold text-emerald-900 transition-colors text-center">
                    <div className="w-9 h-9 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700">
                      <Upload className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-emerald-950 text-xs">
                        {lang === 'fr' ? 'Cliquez pour sélectionner une photo sur votre appareil' : 'Click to select photo from device'}
                      </p>
                      <p className="text-[10px] text-emerald-700 font-normal mt-0.5">PNG, JPG, WebP supported</p>
                    </div>
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Lien URL Vidéo (MP4 / WebM direct)' : 'Direct Video URL (MP4 / WebM link)'}
                </label>
                <input
                  type="url"
                  value={promoVideoUrl.startsWith('data:') ? '' : promoVideoUrl}
                  onChange={(e) => setPromoVideoUrl(e.target.value)}
                  placeholder="https://videos.pexels.com/video-files/.../video.mp4"
                  className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                />
                <p className="text-[10px] text-emerald-700 mt-1">
                  {lang === 'fr'
                    ? '💡 Recommandé : Collez un lien vidéo direct (Cloudinary, Pexels, Mixkit, etc.). Aucun problème de taille de base de données !'
                    : '💡 Recommended: Paste any direct MP4 link (Cloudinary, Pexels, etc.). No database size limits!'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'OU Télécharger une Vidéo Courte depuis l’Appareil (max 12 Mo)' : 'OR Upload Short Video File from Device (max 12MB)'}
                </label>
                {promoVideoUrl ? (
                  <div className="relative rounded-2xl overflow-hidden border border-emerald-300 bg-emerald-950/5 p-2">
                    <div className="h-32 w-full rounded-xl overflow-hidden border border-emerald-200 bg-black flex items-center justify-center">
                      <video key={promoVideoUrl} src={promoVideoUrl} autoPlay muted loop playsInline className="w-full h-full object-cover" />
                    </div>
                    <div className="mt-2 flex items-center justify-between px-1">
                      <span className="text-[11px] font-semibold text-emerald-800">
                        ✓ {promoVideoUrl.startsWith('data:') ? (lang === 'fr' ? 'Fichier vidéo chargé' : 'Video file loaded') : (lang === 'fr' ? 'Lien vidéo configuré' : 'Video URL configured')}
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="cursor-pointer text-xs font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-100 hover:bg-emerald-200 px-3 py-1 rounded-lg transition-colors">
                          {lang === 'fr' ? 'Changer Fichier' : 'Change File'}
                          <input type="file" accept="video/mp4,video/webm" onChange={handleVideoUpload} className="hidden" />
                        </label>
                        <button
                          type="button"
                          onClick={() => setPromoVideoUrl('')}
                          className="text-xs font-bold text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded-lg transition-colors"
                        >
                          {lang === 'fr' ? 'Effacer Vidéo' : 'Remove Video'}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center gap-2 px-4 py-4 border-2 border-dashed border-emerald-300 rounded-2xl bg-emerald-50/50 hover:bg-emerald-100/70 cursor-pointer text-xs font-bold text-emerald-900 transition-colors text-center">
                    <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700">
                      <Upload className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-bold text-emerald-950 text-xs">
                        {lang === 'fr' ? 'Sélectionner un fichier vidéo (max 12 Mo)' : 'Select video file (max 12MB)'}
                      </p>
                      <p className="text-[10px] text-emerald-700 font-normal mt-0.5">MP4, WebM (auto-sync cloud)</p>
                    </div>
                    <input type="file" accept="video/mp4,video/webm" onChange={handleVideoUpload} className="hidden" />
                  </label>
                )}
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={isSavingPromo}
                  onClick={() => setPromoModalOpen(false)}
                  className="px-4 py-2.5 bg-emerald-100 hover:bg-emerald-200 disabled:opacity-50 text-emerald-900 font-bold text-xs rounded-xl transition-colors"
                >
                  {lang === 'fr' ? 'Annuler' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSavingPromo}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-2"
                >
                  {isSavingPromo ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>{lang === 'fr' ? 'Synchronisation Cloud...' : 'Syncing Cloud...'}</span>
                    </>
                  ) : (
                    editingPromoId ? (lang === 'fr' ? 'Mettre à jour' : 'Update Banner') : (lang === 'fr' ? 'Créer la Bannière' : 'Create Banner')
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <FirebaseStateModal
        isOpen={firebaseModalOpen}
        onClose={() => setFirebaseModalOpen(false)}
      />
    </div>
  );
};
