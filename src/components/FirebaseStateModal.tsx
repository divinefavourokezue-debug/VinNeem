import React, { useState, useEffect } from 'react';
import { useI18n } from '../services/i18n';
import { storageService } from '../services/storage';
import { checkFirestoreHealth } from '../services/firebase';
import {
  Cloud,
  CloudOff,
  RefreshCw,
  X,
  CheckCircle2,
  AlertTriangle,
  Database,
  Activity,
  Server,
  ExternalLink,
  ShieldCheck,
  Zap,
  Users,
  Building2,
  Receipt,
  FileText
} from 'lucide-react';

interface FirebaseStateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onShowToast?: (msg: string) => void;
}

export const FirebaseStateModal: React.FC<FirebaseStateModalProps> = ({ isOpen, onClose, onShowToast }) => {
  const { lang } = useI18n();
  const [syncStatus, setSyncStatus] = useState(() => storageService.getSyncStatus());
  const [isTestingPing, setIsTestingPing] = useState(false);
  const [pingResult, setPingResult] = useState<{ ok: boolean; latencyMs: number; error?: string } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Live collection document counts
  const [tenantCount, setTenantCount] = useState(() => storageService.getTenants().length);
  const [propertyCount, setPropertyCount] = useState(() => storageService.getProperties().length);
  const [landlordCount, setLandlordCount] = useState(() => storageService.getLandlords().length);
  const [paymentCount, setPaymentCount] = useState(() => storageService.getPayments().length);
  const [userCount, setUserCount] = useState(() => storageService.getUsers().length);
  const [logCount, setLogCount] = useState(() => storageService.getAuditLogs().length);

  const updateCounts = () => {
    setTenantCount(storageService.getTenants().length);
    setPropertyCount(storageService.getProperties().length);
    setLandlordCount(storageService.getLandlords().length);
    setPaymentCount(storageService.getPayments().length);
    setUserCount(storageService.getUsers().length);
    setLogCount(storageService.getAuditLogs().length);
    setSyncStatus(storageService.getSyncStatus());
  };

  useEffect(() => {
    if (isOpen) {
      updateCounts();
      runPingCheck();
    }
  }, [isOpen]);

  const runPingCheck = async () => {
    setIsTestingPing(true);
    try {
      const res = await checkFirestoreHealth();
      setPingResult(res);
    } catch (err: any) {
      setPingResult({ ok: false, latencyMs: 0, error: err?.message || String(err) });
    } finally {
      setIsTestingPing(false);
    }
  };

  const handleForceRefresh = async () => {
    setIsRefreshing(true);
    try {
      const res = await storageService.refreshFromCloud();
      updateCounts();
      if (res.success) {
        if (onShowToast) {
          onShowToast(
            lang === 'fr'
              ? `Synchronisation Firebase réussie (${res.count} résidents rechargés) !`
              : `Firebase sync successful (${res.count} residents reloaded)!`
          );
        }
      } else {
        if (onShowToast) {
          onShowToast(res.error || (lang === 'fr' ? 'Synchronisation locale active.' : 'Local sync active.'));
        }
      }
    } catch (e) {
      // ignore
    } finally {
      setIsRefreshing(false);
      runPingCheck();
    }
  };

  if (!isOpen) return null;

  const isQuota =
    syncStatus.lastSyncError?.includes('Quota') ||
    localStorage.getItem('vinneem_quota_exceeded') === 'true';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl border-2 border-emerald-300 relative animate-in zoom-in-95 duration-200 overflow-hidden">
        
        {/* Header */}
        <div className="p-5 sm:p-6 bg-emerald-950 text-white flex items-center justify-between shrink-0 border-b border-emerald-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-800/80 flex items-center justify-center border border-emerald-600/50 shadow-inner">
              <Database className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="font-black text-lg text-white tracking-tight flex items-center gap-2">
                <span>{lang === 'fr' ? 'État du Backend Firebase' : 'Firebase Backend State'}</span>
                <span className="text-[10px] uppercase font-mono font-extrabold px-2 py-0.5 rounded-full bg-emerald-800/80 text-emerald-300 border border-emerald-700">
                  vinneem-644e5
                </span>
              </h2>
              <p className="text-xs text-emerald-300/80 font-medium">
                {lang === 'fr'
                  ? 'Statut du serveur, réplication en direct & collections Cloud'
                  : 'Server status, live replication & Cloud collections'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-2xl bg-emerald-900/60 hover:bg-emerald-800 text-emerald-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto custom-scrollbar flex-1 text-xs">
          
          {/* Main Status Banner */}
          <div
            className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
              isQuota
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : syncStatus.lastSyncError
                ? 'bg-rose-50 border-rose-300 text-rose-950'
                : 'bg-emerald-50 border-emerald-300 text-emerald-950'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isQuota
                    ? 'bg-amber-200 text-amber-800'
                    : syncStatus.lastSyncError
                    ? 'bg-rose-200 text-rose-800'
                    : 'bg-emerald-200 text-emerald-900'
                }`}
              >
                {isQuota ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : syncStatus.lastSyncError ? (
                  <CloudOff className="w-5 h-5" />
                ) : (
                  <Cloud className="w-5 h-5" />
                )}
              </div>
              <div>
                <h4 className="font-extrabold text-sm">
                  {isQuota
                    ? (lang === 'fr' ? 'Mode Local Actif (Quota Cloud atteint)' : 'Local Mode Active (Cloud Quota reached)')
                    : syncStatus.lastSyncError
                    ? (lang === 'fr' ? 'Note de Connexion Cloud' : 'Cloud Connection Note')
                    : (lang === 'fr' ? 'Firebase Firestore 100% Fonctionnel' : 'Firebase Firestore 100% Connected')}
                </h4>
                <p className="text-[11px] opacity-80 mt-0.5 leading-snug">
                  {isQuota
                    ? (lang === 'fr'
                        ? 'Vos actions (résidents, propriétés, paiements) sont sauvegardées localement en sécurité. La synchro cloud reprend au reset quotidien.'
                        : 'Your actions (residents, properties, payments) are saved locally safely. Cloud sync resumes at daily reset.')
                    : syncStatus.lastSyncError
                    ? syncStatus.lastSyncError
                    : (lang === 'fr'
                        ? 'Base de données active en temps réel. Données synchronisées instantanément.'
                        : 'Live real-time database active. Data replicated instantaneously.')}
                </p>
              </div>
            </div>

            <span className="flex h-3 w-3 relative shrink-0">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  isQuota ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
              ></span>
              <span
                className={`relative inline-flex rounded-full h-3 w-3 ${
                  isQuota ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              ></span>
            </span>
          </div>

          {/* Project & Connection Metrics Card */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Cloud Config */}
            <div className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-2">
              <div className="flex items-center gap-2 text-neutral-500 font-bold uppercase tracking-wider text-[10px]">
                <Server className="w-3.5 h-3.5 text-emerald-700" />
                <span>{lang === 'fr' ? 'Configuration Projet' : 'Project Config'}</span>
              </div>
              <div className="space-y-1 font-mono text-[11px]">
                <div className="flex justify-between">
                  <span className="text-neutral-500">Project ID:</span>
                  <span className="font-bold text-neutral-900">vinneem-644e5</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-500">Auth Domain:</span>
                  <span className="font-bold text-neutral-800 truncate max-w-[140px]">
                    vinneem-644e5...
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-500">Database ID:</span>
                  <span className="font-bold text-emerald-800">(default)</span>
                </div>
              </div>
            </div>

            {/* Live Ping Latency */}
            <div className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-neutral-500 font-bold uppercase tracking-wider text-[10px]">
                  <Activity className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{lang === 'fr' ? 'Latence Réseau' : 'Network Latency'}</span>
                </div>
                <button
                  type="button"
                  onClick={runPingCheck}
                  disabled={isTestingPing}
                  className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${isTestingPing ? 'animate-spin' : ''}`} />
                  <span>{lang === 'fr' ? 'Tester' : 'Test'}</span>
                </button>
              </div>

              <div className="pt-1">
                {isTestingPing ? (
                  <div className="flex items-center gap-2 text-neutral-500 font-medium">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                    <span>{lang === 'fr' ? 'Mesure en cours...' : 'Testing ping...'}</span>
                  </div>
                ) : pingResult ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-neutral-500 font-medium">{lang === 'fr' ? 'Temps de réponse :' : 'Response time:'}</span>
                      <span className={`font-mono font-extrabold text-sm ${pingResult.ok ? 'text-emerald-800' : 'text-rose-700'}`}>
                        {pingResult.latencyMs} ms
                      </span>
                    </div>
                    {pingResult.ok ? (
                      <p className="text-[10px] text-emerald-700 font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{lang === 'fr' ? 'Serveur Firebase opérationnel' : 'Firebase server online'}</span>
                      </p>
                    ) : (
                      <p className="text-[10px] text-rose-700 font-medium flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{pingResult.error || (lang === 'fr' ? 'Accès refusé' : 'Access denied')}</span>
                      </p>
                    )}
                  </div>
                ) : (
                  <span className="text-neutral-400">{lang === 'fr' ? 'Cliquez sur tester' : 'Click test'}</span>
                )}
              </div>
            </div>
          </div>

          {/* Live Document Counts Section */}
          <div className="space-y-2">
            <h3 className="font-extrabold text-neutral-900 text-xs uppercase tracking-wider flex items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>{lang === 'fr' ? 'Documents Synchronisés en Direct' : 'Live Synced Documents'}</span>
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {/* Tenants */}
              <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-800" />
                  <span className="font-bold text-neutral-800 text-xs">{lang === 'fr' ? 'Locataires' : 'Residents'}</span>
                </div>
                <span className="font-mono font-black text-emerald-950 text-sm bg-white px-2 py-0.5 rounded-md border border-emerald-300">
                  {tenantCount}
                </span>
              </div>

              {/* Properties */}
              <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-800" />
                  <span className="font-bold text-neutral-800 text-xs">{lang === 'fr' ? 'Propriétés' : 'Properties'}</span>
                </div>
                <span className="font-mono font-black text-emerald-950 text-sm bg-white px-2 py-0.5 rounded-md border border-emerald-300">
                  {propertyCount}
                </span>
              </div>

              {/* Landlords */}
              <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-800" />
                  <span className="font-bold text-neutral-800 text-xs">{lang === 'fr' ? 'Bailleurs' : 'Owners'}</span>
                </div>
                <span className="font-mono font-black text-emerald-950 text-sm bg-white px-2 py-0.5 rounded-md border border-emerald-300">
                  {landlordCount}
                </span>
              </div>

              {/* Payments */}
              <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-emerald-800" />
                  <span className="font-bold text-neutral-800 text-xs">{lang === 'fr' ? 'Paiements' : 'Payments'}</span>
                </div>
                <span className="font-mono font-black text-emerald-950 text-sm bg-white px-2 py-0.5 rounded-md border border-emerald-300">
                  {paymentCount}
                </span>
              </div>

              {/* Users */}
              <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-800" />
                  <span className="font-bold text-neutral-800 text-xs">{lang === 'fr' ? 'Comptes' : 'Users'}</span>
                </div>
                <span className="font-mono font-black text-emerald-950 text-sm bg-white px-2 py-0.5 rounded-md border border-emerald-300">
                  {userCount}
                </span>
              </div>

              {/* Audit Logs */}
              <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-800" />
                  <span className="font-bold text-neutral-800 text-xs">{lang === 'fr' ? 'Historique' : 'Logs'}</span>
                </div>
                <span className="font-mono font-black text-emerald-950 text-sm bg-white px-2 py-0.5 rounded-md border border-emerald-300">
                  {logCount}
                </span>
              </div>
            </div>
          </div>

          {/* Last Sync Info */}
          <div className="p-3.5 rounded-2xl bg-neutral-100/80 border border-neutral-200 flex items-center justify-between text-[11px] text-neutral-600">
            <span>{lang === 'fr' ? 'Dernière mise à jour :' : 'Last cloud update:'}</span>
            <span className="font-mono font-bold text-neutral-900">
              {syncStatus.lastSyncTime > 0
                ? new Date(syncStatus.lastSyncTime).toLocaleString()
                : (lang === 'fr' ? 'En direct' : 'Live')}
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 bg-neutral-50 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <a
            href="https://console.firebase.google.com/project/vinneem-644e5/firestore"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-neutral-300 hover:bg-neutral-100 text-neutral-700 font-bold text-xs transition-colors shadow-2xs"
          >
            <span>{lang === 'fr' ? 'Console Firebase' : 'Firebase Console'}</span>
            <ExternalLink className="w-3.5 h-3.5 text-neutral-500" />
          </a>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleForceRefresh}
              disabled={isRefreshing}
              className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-extrabold text-xs transition-colors shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>
                {isRefreshing
                  ? (lang === 'fr' ? 'Rechargement...' : 'Refreshing...')
                  : (lang === 'fr' ? 'Forcer la Synchro' : 'Force Refresh')}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-neutral-200 hover:bg-neutral-300 text-neutral-800 font-bold text-xs transition-colors cursor-pointer"
            >
              {lang === 'fr' ? 'Fermer' : 'Close'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
