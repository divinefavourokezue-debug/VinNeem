import React, { useState } from 'react';
import { AdminPermissions, CurrentUserSession, SubAdmin } from '../types';
import { storageService } from '../services/storage';
import { useI18n } from '../services/i18n';
import { isPasswordHashed } from '../utils/security';
import {
  ShieldCheck,
  UserPlus,
  RefreshCw,
  Copy,
  Check,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  Lock,
  Shield,
  Users,
  Sparkles,
  X
} from 'lucide-react';

interface SubAdminsManagerProps {
  subAdmins: SubAdmin[];
  currentSession: CurrentUserSession;
  onShowToast: (msg: string) => void;
}

const DEFAULT_PERMISSIONS: AdminPermissions = {
  viewAgents: true,
  createAgents: true,
  manageAgents: false,
  managePromos: false,
  viewAudit: false,
  viewFirebaseHealth: false
};

function generateSubAdminCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `ADM-${num}`;
}

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$';
  let pass = '';
  for (let i = 0; i < 10; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
}

export const SubAdminsManager: React.FC<SubAdminsManagerProps> = ({
  subAdmins,
  currentSession,
  onShowToast
}) => {
  const { lang } = useI18n();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [email, setEmail] = useState('');
  const [accessCode, setAccessCode] = useState(() => generateSubAdminCode());
  const [tempPassword, setTempPassword] = useState(() => generateTempPassword());
  const [permissions, setPermissions] = useState<AdminPermissions>({ ...DEFAULT_PERMISSIONS });

  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [issuedSubAdminCreds, setIssuedSubAdminCreds] = useState<{
    name: string;
    accessCode: string;
    plainPassword: string;
  } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setRoleTitle('');
    setEmail('');
    setAccessCode(generateSubAdminCode());
    setTempPassword(generateTempPassword());
    setPermissions({ ...DEFAULT_PERMISSIONS });
  };

  const applyPreset = (preset: 'registrar' | 'operations' | 'auditor' | 'full') => {
    if (preset === 'registrar') {
      setRoleTitle(lang === 'fr' ? 'Enregistreur Agences' : 'Agency Registrar');
      setPermissions({
        viewAgents: true,
        createAgents: true,
        manageAgents: false,
        managePromos: false,
        viewAudit: false,
        viewFirebaseHealth: false
      });
    } else if (preset === 'operations') {
      setRoleTitle(lang === 'fr' ? 'Gestionnaire Opérations' : 'Operations Manager');
      setPermissions({
        viewAgents: true,
        createAgents: true,
        manageAgents: true,
        managePromos: true,
        viewAudit: false,
        viewFirebaseHealth: false
      });
    } else if (preset === 'auditor') {
      setRoleTitle(lang === 'fr' ? 'Auditeur Lecture Seule' : 'Read-Only Auditor');
      setPermissions({
        viewAgents: true,
        createAgents: false,
        manageAgents: false,
        managePromos: false,
        viewAudit: true,
        viewFirebaseHealth: true
      });
    } else {
      setRoleTitle(lang === 'fr' ? 'Superviseur Adjoint' : 'Deputy Supervisor');
      setPermissions({
        viewAgents: true,
        createAgents: true,
        manageAgents: true,
        managePromos: true,
        viewAudit: true,
        viewFirebaseHealth: true
      });
    }
  };

  const handleEdit = (sa: SubAdmin) => {
    setEditingId(sa.id);
    setName(sa.name);
    setRoleTitle(sa.roleTitle || '');
    setEmail(sa.email);
    setAccessCode(sa.accessCode);
    setTempPassword(isPasswordHashed(sa.tempPassword) ? '' : sa.tempPassword);
    setPermissions({
      viewAgents: !!sa.permissions?.viewAgents,
      createAgents: !!sa.permissions?.createAgents,
      manageAgents: !!sa.permissions?.manageAgents,
      managePromos: !!sa.permissions?.managePromos,
      viewAudit: !!sa.permissions?.viewAudit,
      viewFirebaseHealth: !!sa.permissions?.viewFirebaseHealth
    });
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    onShowToast(lang === 'fr' ? 'Copié dans le presse-papier !' : 'Copied to clipboard!');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const togglePermission = (key: keyof AdminPermissions) => {
    setPermissions((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      // If granting manageAgents without viewAgents, auto-enable viewAgents so the directory is visible
      if (key === 'manageAgents' && next.manageAgents) {
        next.viewAgents = true;
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = accessCode.trim().toUpperCase();
    const cleanPass = tempPassword.trim();

    const existing = editingId ? subAdmins.find((sa) => sa.id === editingId) : undefined;
    const effectivePass = cleanPass || existing?.tempPassword || '';

    if (!cleanName || !cleanEmail || !cleanCode || !effectivePass) {
      onShowToast(
        lang === 'fr'
          ? 'Veuillez remplir le nom, l’email, le code d’accès et le mot de passe.'
          : 'Please fill in name, email, access code, and password.'
      );
      return;
    }

    if (cleanEmail === 'admin2026@vinneem.com' || cleanEmail === 'admin@vinneem.com') {
      onShowToast(
        lang === 'fr'
          ? 'Cet email est réservé à l’Administrateur Principal.'
          : 'This email is reserved for the Primary Administrator.'
      );
      return;
    }

    const duplicate = subAdmins.find(
      (sa) =>
        sa.id !== editingId &&
        (sa.email.trim().toLowerCase() === cleanEmail || sa.accessCode.trim().toUpperCase() === cleanCode)
    );
    if (duplicate) {
      onShowToast(
        lang === 'fr'
          ? 'Un administrateur secondaire utilise déjà cet email ou ce code.'
          : 'Another secondary admin already uses this email or access code.'
      );
      return;
    }

    const subAdminRecord: SubAdmin = {
      id: editingId || `subadmin-${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      roleTitle: roleTitle.trim() || (lang === 'fr' ? 'Administrateur Secondaire' : 'Secondary Admin'),
      accessCode: cleanCode,
      tempPassword: effectivePass,
      status: existing?.status || 'active',
      permissions,
      createdAt: existing?.createdAt || new Date().toISOString(),
      createdBy: existing?.createdBy || currentSession.name
    };

    await storageService.saveSubAdmin(subAdminRecord);

    if (cleanPass && !isPasswordHashed(cleanPass)) {
      setIssuedSubAdminCreds({
        name: cleanName,
        accessCode: cleanCode,
        plainPassword: cleanPass
      });
    }

    const permCount = Object.values(permissions).filter(Boolean).length;
    await storageService.logActivity({
      actionType: editingId ? 'subadmin_updated' : 'subadmin_created',
      title: editingId
        ? `${lang === 'fr' ? 'Admin Secondaire modifié' : 'Secondary Admin updated'} : ${cleanName}`
        : `${lang === 'fr' ? 'Nouvel Admin Secondaire créé' : 'New Secondary Admin created'} : ${cleanName}`,
      description: `${subAdminRecord.roleTitle} (${cleanCode}) · ${permCount}/6 ${lang === 'fr' ? 'permissions activées' : 'permissions enabled'}`,
      actorRole: 'admin',
      actorName: `${currentSession.name} (${lang === 'fr' ? 'Principal' : 'Primary'})`,
      reference: cleanCode,
      badge: cleanCode
    });

    onShowToast(
      editingId
        ? (lang === 'fr' ? `Permissions mises à jour pour ${cleanName}` : `Updated permissions for ${cleanName}`)
        : (lang === 'fr' ? `Administrateur secondaire créé : ${cleanName}` : `Secondary admin created: ${cleanName}`)
    );
    resetForm();
  };

  const handleResetSubAdminPassword = async (sa: SubAdmin) => {
    const newPlain = generateTempPassword();
    await storageService.saveSubAdmin({ ...sa, tempPassword: newPlain });
    setIssuedSubAdminCreds({
      name: sa.name,
      accessCode: sa.accessCode,
      plainPassword: newPlain
    });
    onShowToast(
      lang === 'fr' ? `Nouveau mot de passe généré pour ${sa.name}` : `New password issued for ${sa.name}`
    );
  };

  const handleToggleStatus = async (sa: SubAdmin) => {
    const nextStatus: 'active' | 'suspended' = sa.status === 'active' ? 'suspended' : 'active';
    const updated: SubAdmin = { ...sa, status: nextStatus };
    await storageService.saveSubAdmin(updated);

    await storageService.logActivity({
      actionType: 'subadmin_updated',
      title: `${sa.name} (${sa.accessCode}) : ${nextStatus === 'suspended' ? (lang === 'fr' ? 'Suspendu' : 'Suspended') : (lang === 'fr' ? 'Réactivé' : 'Activated')}`,
      description:
        nextStatus === 'suspended'
          ? (lang === 'fr' ? 'Accès administrateur secondaire suspendu.' : 'Secondary administrator access suspended.')
          : (lang === 'fr' ? 'Accès administrateur secondaire réactivé.' : 'Secondary administrator access restored.'),
      actorRole: 'admin',
      actorName: `${currentSession.name} (${lang === 'fr' ? 'Principal' : 'Primary'})`,
      reference: sa.accessCode,
      badge: nextStatus.toUpperCase()
    });

    onShowToast(
      nextStatus === 'suspended'
        ? (lang === 'fr' ? `${sa.name} suspendu` : `${sa.name} suspended`)
        : (lang === 'fr' ? `${sa.name} activé` : `${sa.name} activated`)
    );
  };

  const handleDelete = async (sa: SubAdmin) => {
    await storageService.deleteSubAdmin(sa.id);
    setConfirmDeleteId(null);
    if (editingId === sa.id) resetForm();

    await storageService.logActivity({
      actionType: 'subadmin_deleted',
      title: `${lang === 'fr' ? 'Admin Secondaire supprimé' : 'Secondary Admin deleted'} : ${sa.name}`,
      description: `${sa.email} (${sa.accessCode}) retiré de l’équipe d’administration.`,
      actorRole: 'admin',
      actorName: `${currentSession.name} (${lang === 'fr' ? 'Principal' : 'Primary'})`,
      reference: sa.accessCode,
      badge: 'DELETED'
    });

    onShowToast(lang === 'fr' ? 'Administrateur secondaire supprimé' : 'Secondary admin removed');
  };

  const permissionItems: Array<{ key: keyof AdminPermissions; labelFr: string; labelEn: string; descFr: string; descEn: string }> = [
    {
      key: 'viewAgents',
      labelFr: 'Voir le Répertoire des Agences',
      labelEn: 'View Agency Directory',
      descFr: 'Consulter la liste des agences immobilières enregistrées.',
      descEn: 'View the list of registered real estate agencies.'
    },
    {
      key: 'createAgents',
      labelFr: 'Enregistrer de Nouvelles Agences',
      labelEn: 'Register New Agencies',
      descFr: 'Provisionner de nouveaux comptes agences et générer leurs codes.',
      descEn: 'Provision new agency accounts and generate credentials.'
    },
    {
      key: 'manageAgents',
      labelFr: 'Gérer / Suspendre / Supprimer Agences',
      labelEn: 'Manage / Suspend / Delete Agencies',
      descFr: 'Voir les mots de passe agences, suspendre, activer ou supprimer.',
      descEn: 'View agency passwords, suspend, activate, or delete agencies.'
    },
    {
      key: 'managePromos',
      labelFr: 'Gérer les Bannières Promo',
      labelEn: 'Manage Promo Banners',
      descFr: 'Ajouter, modifier ou supprimer les bannières et vidéos d’accueil.',
      descEn: 'Add, edit, or delete home promotional banners and videos.'
    },
    {
      key: 'viewAudit',
      labelFr: 'Consulter le Journal Global',
      labelEn: 'View Global Audit Log',
      descFr: 'Suivre toutes les activités du réseau dans le journal d’audit.',
      descEn: 'Inspect network-wide activity inside the global audit stream.'
    },
    {
      key: 'viewFirebaseHealth',
      labelFr: 'Voir Santé Firebase & Diagnostics',
      labelEn: 'View Firebase Health & Diagnostics',
      descFr: 'Accéder à l’onglet de diagnostic serveur et synchronisation Cloud.',
      descEn: 'Access Cloud Firestore diagnostics and health ping tab.'
    }
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-in fade-in">
      {/* Left Column: Provision / Edit Secondary Admin */}
      <div className="bg-white p-6 rounded-3xl border border-emerald-200 shadow-md space-y-5 lg:col-span-1">
        <div className="flex items-center justify-between pb-3 border-b border-emerald-100">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-emerald-700" />
            <h3 className="font-bold text-emerald-950 text-base">
              {editingId
                ? (lang === 'fr' ? 'Modifier Admin Secondaire' : 'Edit Secondary Admin')
                : (lang === 'fr' ? 'Créer un Admin Secondaire' : 'Create Secondary Admin')}
            </h3>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 transition-colors cursor-pointer"
              title={lang === 'fr' ? 'Annuler modification' : 'Cancel editing'}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Code & Temp Password Box */}
          <div className="grid grid-cols-2 gap-3 p-3 bg-emerald-50 rounded-xl border border-emerald-200">
            <div>
              <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                {lang === 'fr' ? 'Code Admin' : 'Admin Code'}
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  required
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-emerald-300 rounded-lg text-emerald-950 font-bold"
                />
                <button
                  type="button"
                  onClick={() => setAccessCode(generateSubAdminCode())}
                  className="p-1.5 bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer"
                  title={lang === 'fr' ? 'Nouveau code' : 'Generate new code'}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                {lang === 'fr' ? 'Mot de Passe' : 'Password'}
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  required={!editingId}
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  placeholder={editingId ? (lang === 'fr' ? '(Inchangé si vide)' : '(Keep current)') : ''}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-emerald-300 rounded-lg text-emerald-950 font-bold"
                />
                <button
                  type="button"
                  onClick={() => setTempPassword(generateTempPassword())}
                  className="p-1.5 bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer"
                  title={lang === 'fr' ? 'Générer mot de passe' : 'Generate password'}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            <div>
              <label className="block text-xs font-bold text-emerald-950 mb-1">
                {lang === 'fr' ? 'Nom Complet *' : 'Full Name *'}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={lang === 'fr' ? 'Ex: Amadou Diallo' : 'e.g. Amadou Diallo'}
                className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-emerald-950 mb-1">
                {lang === 'fr' ? 'Email de Connexion *' : 'Login Email *'}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ops@vinneem.com"
                className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-emerald-950 mb-1">
                {lang === 'fr' ? 'Intitulé du Poste (optionnel)' : 'Role Title (optional)'}
              </label>
              <input
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder={lang === 'fr' ? 'Ex: Opérateur Agences, Auditeur...' : 'e.g. Agency Registrar, Auditor...'}
                className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
              />
            </div>
          </div>

          {/* Quick Role Presets */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-emerald-900 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              {lang === 'fr' ? 'Profils Rapides :' : 'Quick Permission Presets:'}
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => applyPreset('registrar')}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-950 text-[11px] font-bold transition-colors text-left cursor-pointer"
              >
                {lang === 'fr' ? 'Enregistreur Agences' : 'Agency Registrar'}
              </button>
              <button
                type="button"
                onClick={() => applyPreset('operations')}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-950 text-[11px] font-bold transition-colors text-left cursor-pointer"
              >
                {lang === 'fr' ? 'Opérations' : 'Operations'}
              </button>
              <button
                type="button"
                onClick={() => applyPreset('auditor')}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-950 text-[11px] font-bold transition-colors text-left cursor-pointer"
              >
                {lang === 'fr' ? 'Auditeur (Lecture)' : 'Read-Only Auditor'}
              </button>
              <button
                type="button"
                onClick={() => applyPreset('full')}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-950 hover:bg-emerald-900 border border-emerald-800 text-emerald-200 text-[11px] font-bold transition-colors text-left cursor-pointer"
              >
                {lang === 'fr' ? 'Tout Activer (6/6)' : 'Enable All (6/6)'}
              </button>
            </div>
          </div>

          {/* Granular Permissions Checklist */}
          <div className="space-y-2 pt-1">
            <label className="block text-xs font-extrabold text-emerald-950">
              {lang === 'fr' ? 'Autorisations Accordées' : 'Granted Permissions'}
            </label>
            <div className="space-y-2">
              {permissionItems.map((item) => {
                const checked = permissions[item.key];
                return (
                  <label
                    key={item.key}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                      checked
                        ? 'bg-emerald-50 border-emerald-400 shadow-2xs'
                        : 'bg-neutral-50/70 border-neutral-200 hover:border-emerald-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePermission(item.key)}
                      className="mt-0.5 w-4 h-4 accent-emerald-700 rounded cursor-pointer shrink-0"
                    />
                    <div className="leading-tight">
                      <span className="text-xs font-bold text-emerald-950 block">
                        {lang === 'fr' ? item.labelFr : item.labelEn}
                      </span>
                      <span className="text-[10px] text-emerald-800/80 font-medium block mt-0.5">
                        {lang === 'fr' ? item.descFr : item.descEn}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="pt-1 flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                {lang === 'fr' ? 'Annuler' : 'Cancel'}
              </button>
            )}
            <button
              type="submit"
              className="flex-1 py-2.5 px-4 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {editingId
                  ? (lang === 'fr' ? 'Enregistrer les Permissions' : 'Save Permissions')
                  : (lang === 'fr' ? 'Créer Admin Secondaire' : 'Create Secondary Admin')}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* Right Column: Secondary Admins Directory */}
      <div className="bg-white p-6 rounded-3xl border border-emerald-200 shadow-md space-y-5 lg:col-span-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-emerald-100">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-extrabold uppercase tracking-wider mb-1.5">
              <Lock className="w-3 h-3 text-amber-700" />
              <span>{lang === 'fr' ? 'Exclusif Administrateur Principal' : 'Primary Admin Exclusive'}</span>
            </div>
            <h3 className="font-bold text-emerald-950 text-lg">
              {lang === 'fr' ? 'Administrateurs Secondaires & Contrôle d’Accès' : 'Secondary Admins & Role Permissions'}
            </h3>
            <p className="text-xs text-emerald-800 font-medium">
              {lang === 'fr'
                ? 'Créez des comptes administrateurs secondaires avec des accès sur mesure. Seul l’Administrateur Principal voit cet onglet.'
                : 'Provision secondary administrators with tailored access rights. Only the Primary Administrator can see this panel.'}
            </p>
          </div>
          <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200 shrink-0 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-emerald-700" />
            <span>{subAdmins.length} {lang === 'fr' ? 'Compte(s)' : 'Account(s)'}</span>
          </span>
        </div>

        {/* Hierarchy Info Card */}
        <div className="p-4 rounded-2xl bg-emerald-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-emerald-800">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-900 border border-emerald-700 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-white">
                  {lang === 'fr' ? 'Administrateur Principal (Vous)' : 'Primary Administrator (You)'}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-400 text-emerald-950 uppercase">
                  Super Admin
                </span>
              </div>
              <p className="text-[11px] text-emerald-300 mt-0.5">
                {lang === 'fr'
                  ? 'Accès illimité à toutes les agences, bannières, journaux d’audit et gestion des admins secondaires.'
                  : 'Unrestricted access to all agencies, promo banners, global audit logs, and secondary admin governance.'}
              </p>
            </div>
          </div>
        </div>

        {/* One-Time Credentials Display */}
        {issuedSubAdminCreds && (
          <div className="p-4 rounded-2xl bg-emerald-950 text-white border border-amber-400/50 space-y-2 animate-in fade-in">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                {lang === 'fr'
                  ? `Identifiants à usage unique pour ${issuedSubAdminCreds.name} (copiez maintenant — stocké chiffré)`
                  : `One-Time Credentials for ${issuedSubAdminCreds.name} (copy now — stored encrypted)`}
              </span>
              <button
                type="button"
                onClick={() => setIssuedSubAdminCreds(null)}
                className="p-1 rounded-lg hover:bg-emerald-900 text-emerald-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-900 border border-emerald-700">
                Code: <strong>{issuedSubAdminCreds.accessCode}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-900 border border-emerald-700">
                Pass: <strong>{issuedSubAdminCreds.plainPassword}</strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    `Code: ${issuedSubAdminCreds.accessCode} | Password: ${issuedSubAdminCreds.plainPassword}`,
                    'issued-subadmin-creds'
                  )
                }
                className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-emerald-950 font-sans font-extrabold cursor-pointer flex items-center gap-1"
              >
                {copiedId === 'issued-subadmin-creds' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{lang === 'fr' ? 'Tout Copier' : 'Copy Both'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Sub-Admins List */}
        {subAdmins.length === 0 ? (
          <div className="p-10 text-center rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 space-y-2">
            <Users className="w-10 h-10 text-emerald-500 mx-auto" />
            <h4 className="font-bold text-emerald-950 text-sm">
              {lang === 'fr' ? 'Aucun administrateur secondaire enregistré' : 'No secondary administrators yet'}
            </h4>
            <p className="text-xs text-emerald-800 max-w-md mx-auto">
              {lang === 'fr'
                ? 'Utilisez le formulaire à gauche pour créer un administrateur secondaire et choisir exactement ce qu’il peut voir et enregistrer.'
                : 'Use the form on the left to create a secondary administrator and choose exactly what they can view and register.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {subAdmins.map((sa) => {
              const isPassVisible = showPasswords[sa.id];
              const isHashed = isPasswordHashed(sa.tempPassword);
              const activePerms = permissionItems.filter((p) => sa.permissions?.[p.key]);

              return (
                <div
                  key={sa.id}
                  className={`p-4 rounded-2xl border transition-all space-y-3 ${
                    editingId === sa.id
                      ? 'border-emerald-600 bg-emerald-50/80 ring-2 ring-emerald-500/20'
                      : 'border-emerald-200 bg-emerald-50/40'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-extrabold text-emerald-950 text-sm">{sa.name}</h4>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md inline-flex items-center gap-1 ${
                            sa.status === 'active'
                              ? 'bg-emerald-200 text-emerald-950'
                              : 'bg-rose-200 text-rose-950'
                          }`}
                        >
                          {sa.status === 'active' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <XCircle className="w-3 h-3" />
                          )}
                          {sa.status === 'active'
                            ? (lang === 'fr' ? 'Actif' : 'Active')
                            : (lang === 'fr' ? 'Suspendu' : 'Suspended')}
                        </span>
                        {sa.roleTitle && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-emerald-300 text-emerald-900">
                            {sa.roleTitle}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-emerald-800">{sa.email}</p>
                    </div>

                    {/* Credentials Chips */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1.5 bg-white border border-emerald-300 px-2.5 py-1 rounded-xl text-xs font-mono font-bold text-emerald-950 shadow-2xs">
                        <span>{sa.accessCode}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(sa.accessCode, `sa-code-${sa.id}`)}
                          className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-800 transition-colors cursor-pointer"
                          title={lang === 'fr' ? 'Copier le code' : 'Copy Code'}
                        >
                          {copiedId === `sa-code-${sa.id}` ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      {isHashed ? (
                        <div className="flex items-center gap-1.5 bg-white border border-emerald-300 px-2.5 py-1 rounded-xl text-[11px] font-bold text-emerald-900 shadow-2xs">
                          <Lock className="w-3.5 h-3.5 text-emerald-700" />
                          <span>{lang === 'fr' ? 'Chiffré' : 'Encrypted'}</span>
                          <button
                            type="button"
                            onClick={() => handleResetSubAdminPassword(sa)}
                            className="ml-1 px-2 py-0.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-[10px] font-bold transition-colors cursor-pointer"
                            title={lang === 'fr' ? 'Réinitialiser le mot de passe' : 'Reset Password'}
                          >
                            {lang === 'fr' ? 'Réinitialiser' : 'Reset'}
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 bg-white border border-emerald-300 px-2.5 py-1 rounded-xl text-xs font-mono font-bold text-emerald-950 shadow-2xs">
                          <span>{isPassVisible ? sa.tempPassword : '••••••••'}</span>
                          <button
                            type="button"
                            onClick={() => setShowPasswords({ ...showPasswords, [sa.id]: !isPassVisible })}
                            className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-800 transition-colors cursor-pointer"
                            title={lang === 'fr' ? 'Afficher/Masquer' : 'Toggle Password'}
                          >
                            {isPassVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(sa.tempPassword, `sa-pass-${sa.id}`)}
                            className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-800 transition-colors cursor-pointer"
                            title={lang === 'fr' ? 'Copier mot de passe' : 'Copy Password'}
                          >
                            {copiedId === `sa-pass-${sa.id}` ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Active Permissions Summary */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-emerald-200/70">
                    <span className="text-[10px] font-bold text-emerald-800 uppercase mr-1">
                      {lang === 'fr' ? 'Accès :' : 'Permissions:'}
                    </span>
                    {activePerms.length === 0 ? (
                      <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md">
                        {lang === 'fr' ? 'Aucune permission active' : 'No active permissions'}
                      </span>
                    ) : (
                      activePerms.map((p) => (
                        <span
                          key={p.key}
                          className="text-[10px] font-bold text-emerald-900 bg-white border border-emerald-200 px-2 py-0.5 rounded-md"
                        >
                          ✓ {lang === 'fr' ? p.labelFr : p.labelEn}
                        </span>
                      ))
                    )}
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-emerald-200/70">
                    <button
                      type="button"
                      onClick={() => handleEdit(sa)}
                      className="px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-950 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{lang === 'fr' ? 'Modifier Permissions' : 'Edit Permissions'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleStatus(sa)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        sa.status === 'active'
                          ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                          : 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                      }`}
                    >
                      {sa.status === 'active'
                        ? (lang === 'fr' ? 'Suspendre' : 'Suspend')
                        : (lang === 'fr' ? 'Activer' : 'Activate')}
                    </button>

                    {confirmDeleteId === sa.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDelete(sa)}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        >
                          {lang === 'fr' ? 'Confirmer Suppression' : 'Confirm Delete'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        >
                          {lang === 'fr' ? 'Non' : 'No'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(sa.id)}
                        className="p-2 bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 rounded-xl transition-colors cursor-pointer"
                        title={lang === 'fr' ? 'Supprimer' : 'Delete'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
