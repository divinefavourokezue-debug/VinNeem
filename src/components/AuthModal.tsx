import React, { useState } from 'react';
import { X, Lock, KeyRound, Building2, ShieldCheck, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { CurrentUserSession } from '../types';
import { storageService } from '../services/storage';
import { useI18n } from '../services/i18n';
import {
  verifyPassword,
  checkLoginThrottle,
  recordLoginFailure,
  clearLoginFailures
} from '../utils/security';

interface AuthModalProps {
  isOpen: boolean;
  role: 'agent' | 'tenant';
  onClose: () => void;
  onSuccess: (session: CurrentUserSession) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  role = 'agent',
  onClose,
  onSuccess
}) => {
  const { t, lang } = useI18n();

  // Agent Form State
  const [agentCode, setAgentCode] = useState('');
  const [agentPassword, setAgentPassword] = useState('');
  const [showAgentPass, setShowAgentPass] = useState(false);

  // Tenant Form State
  const [tenantCode, setTenantCode] = useState('');
  const [tenantPassword, setTenantPassword] = useState('');
  const [showTenantPass, setShowTenantPass] = useState(false);

  // Error & Submit Feedback
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleAgentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const throttle = checkLoginThrottle('auth-modal-agent');
    if (throttle.blocked) {
      setError(
        lang === 'fr'
          ? `Trop de tentatives. Réessayez dans ${throttle.remainingSeconds}s.`
          : `Too many failed attempts. Please wait ${throttle.remainingSeconds}s.`
      );
      return;
    }

    const cleanCode = agentCode.trim().toUpperCase();
    const cleanPassword = agentPassword.trim();

    if (!cleanCode || !cleanPassword) {
      setError(
        lang === 'fr'
          ? 'Veuillez saisir votre code d’accès agent et votre mot de passe.'
          : 'Please enter your agent access code and password.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await storageService.ensureAuthDirectoryLoaded();
      const agents = storageService.getAgents();
      const matched = agents.find((a) => a.accessCode.toUpperCase() === cleanCode);

      if (!matched) {
        const fail = recordLoginFailure('auth-modal-agent');
        setError(
          fail.blocked
            ? (lang === 'fr' ? `Trop de tentatives. Réessayez dans ${fail.remainingSeconds}s.` : `Too many attempts. Wait ${fail.remainingSeconds}s.`)
            : (lang === 'fr'
                ? `Le code agent "${cleanCode}" n'est pas reconnu. Veuillez utiliser un code délivré par l'Admin.`
                : `Agent code "${cleanCode}" not recognized. Please use an official code provisioned by VinNeem Admin.`)
        );
        return;
      }

      if (matched.status === 'suspended') {
        setError(
          lang === 'fr'
            ? 'Ce compte agent a été suspendu par l’administrateur VinNeem.'
            : 'This agent account has been suspended by VinNeem Administrator.'
        );
        return;
      }

      const isMatch = await verifyPassword(cleanPassword, matched.tempPassword);
      if (!isMatch) {
        const fail = recordLoginFailure('auth-modal-agent');
        setError(
          fail.blocked
            ? (lang === 'fr' ? `Trop de tentatives. Réessayez dans ${fail.remainingSeconds}s.` : `Too many attempts. Wait ${fail.remainingSeconds}s.`)
            : (lang === 'fr'
                ? 'Mot de passe agent incorrect. Veuillez vérifier les identifiants fournis.'
                : 'Incorrect agent password. Please check your credentials.')
        );
        return;
      }

      clearLoginFailures('auth-modal-agent');
      await storageService.upgradeFirebaseEmailSession(matched.email, cleanPassword).catch(() => {});
      const session: CurrentUserSession = {
        role: 'agent',
        id: matched.id,
        name: matched.name,
        email: matched.email,
        code: matched.accessCode,
        agentDetails: matched
      };

      onSuccess(session);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTenantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const throttle = checkLoginThrottle('auth-modal-tenant');
    if (throttle.blocked) {
      setError(
        lang === 'fr'
          ? `Trop de tentatives. Réessayez dans ${throttle.remainingSeconds}s.`
          : `Too many failed attempts. Please wait ${throttle.remainingSeconds}s.`
      );
      return;
    }

    const cleanCode = tenantCode.trim().toUpperCase();
    const cleanPassword = tenantPassword.trim();

    if (!cleanCode || !cleanPassword) {
      setError(
        lang === 'fr'
          ? 'Veuillez saisir votre code d’accès locataire et votre mot de passe.'
          : 'Please enter your resident access code and password.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await storageService.ensureAuthDirectoryLoaded();
      const tenants = storageService.getTenants();
      const matched = tenants.find(
        (t) => t.tenantCode.toUpperCase() === cleanCode || t.email.toLowerCase() === cleanCode.toLowerCase()
      );

      if (!matched) {
        const fail = recordLoginFailure('auth-modal-tenant');
        setError(
          fail.blocked
            ? (lang === 'fr' ? `Trop de tentatives. Réessayez dans ${fail.remainingSeconds}s.` : `Too many attempts. Wait ${fail.remainingSeconds}s.`)
            : (lang === 'fr'
                ? `Le code locataire "${cleanCode}" n'est pas enregistré. Rapprochez-vous de votre agent.`
                : `Resident code "${cleanCode}" not found. Please contact your managing agent.`)
        );
        return;
      }

      if (matched.status === 'suspended') {
        setError(
          lang === 'fr'
            ? 'Ce compte locataire est suspendu.'
            : 'This resident account is suspended.'
        );
        return;
      }

      const isMatch = await verifyPassword(cleanPassword, matched.tempPassword);
      if (!isMatch) {
        const fail = recordLoginFailure('auth-modal-tenant');
        setError(
          fail.blocked
            ? (lang === 'fr' ? `Trop de tentatives. Réessayez dans ${fail.remainingSeconds}s.` : `Too many attempts. Wait ${fail.remainingSeconds}s.`)
            : (lang === 'fr'
                ? 'Mot de passe résident incorrect. Veuillez vérifier vos identifiants.'
                : 'Incorrect resident password. Please verify your credentials.')
        );
        return;
      }

      clearLoginFailures('auth-modal-tenant');
      await storageService.upgradeFirebaseEmailSession(matched.email, cleanPassword).catch(() => {});
      const session: CurrentUserSession = {
        role: 'tenant',
        id: matched.id,
        name: matched.name,
        email: matched.email,
        code: matched.tenantCode,
        tenantDetails: matched
      };

      onSuccess(session);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/40 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-emerald-300 overflow-hidden">
        
        {/* Modal Header */}
        <div className="px-6 py-5 bg-emerald-950 text-white flex items-center justify-between border-b border-emerald-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-900 border border-emerald-700 rounded-xl">
              {role === 'agent' ? <Building2 className="w-5 h-5 text-emerald-400" /> : <KeyRound className="w-5 h-5 text-emerald-400" />}
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">
                {role === 'agent' ? t('agentPortalModalTitle') : t('tenantPortalModalTitle')}
              </h3>
              <p className="text-[10px] text-emerald-400 uppercase font-semibold tracking-wider">
                {t('codeAuthTitle')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-emerald-300 hover:text-white hover:bg-emerald-900 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-xs font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <p className="text-xs text-emerald-800 font-medium mb-5 bg-emerald-50/60 p-3 rounded-2xl border border-emerald-200/80 leading-relaxed">
            {role === 'agent'
              ? t('adminGovernedNote')
              : (lang === 'fr'
                  ? 'Accès Locataire : Saisissez le code d’accès unique et le mot de passe fournis par votre agence de courtage.'
                  : 'Resident Access: Enter the unique access code and password provisioned by your managing broker.')}
          </p>

          {role === 'agent' ? (
            <form onSubmit={handleAgentSubmit} className="space-y-4">
              <div>
                <label htmlFor="modal-agent-code" className="block text-xs font-bold text-emerald-950 mb-1">
                  {t('accessCodeLabel')}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                  <input
                    id="modal-agent-code"
                    name="agentCode"
                    autoComplete="username"
                    type="text"
                    required
                    value={agentCode}
                    onChange={(e) => setAgentCode(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder="AGT-XXXXXX"
                    className="w-full pl-10 pr-4 py-2.5 text-sm font-mono border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950 uppercase cursor-text relative z-10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="modal-agent-pass" className="block text-xs font-bold text-emerald-950 mb-1">
                  {t('tempPasswordLabel')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                  <input
                    id="modal-agent-pass"
                    name="password"
                    autoComplete="current-password"
                    type={showAgentPass ? 'text' : 'password'}
                    required
                    value={agentPassword}
                    onChange={(e) => setAgentPassword(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-10 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950 cursor-text relative z-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAgentPass(!showAgentPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-700 hover:text-emerald-950 z-30 p-1 cursor-pointer"
                  >
                    {showAgentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isSubmitting ? (lang === 'fr' ? 'Vérification...' : 'Verifying...') : t('signInBtn')}</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleTenantSubmit} className="space-y-4">
              <div>
                <label htmlFor="modal-tenant-code" className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Code d’Accès Locataire' : 'Resident Access Code'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                  <input
                    id="modal-tenant-code"
                    name="tenantCode"
                    autoComplete="username"
                    type="text"
                    required
                    value={tenantCode}
                    onChange={(e) => setTenantCode(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder="TNT-XXXXXX"
                    className="w-full pl-10 pr-4 py-2.5 text-sm font-mono border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950 uppercase cursor-text relative z-10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="modal-tenant-pass" className="block text-xs font-bold text-emerald-950 mb-1">
                  {t('tempPasswordLabel')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                  <input
                    id="modal-tenant-pass"
                    name="password"
                    autoComplete="current-password"
                    type={showTenantPass ? 'text' : 'password'}
                    required
                    value={tenantPassword}
                    onChange={(e) => setTenantPassword(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-10 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950 cursor-text relative z-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowTenantPass(!showTenantPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-700 hover:text-emerald-950 z-30 p-1 cursor-pointer"
                  >
                    {showTenantPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isSubmitting ? (lang === 'fr' ? 'Vérification...' : 'Verifying...') : t('signInBtn')}</span>
                </button>
              </div>
            </form>
          )}

          <div className="mt-5 text-center text-xs text-emerald-700 font-medium">
            <p>
              {role === 'agent'
                ? (lang === 'fr' ? 'Besoin d’un accès ? Contactez l’Admin VinNeem.' : 'Need credentials? Contact VinNeem Administrator.')
                : (lang === 'fr' ? 'Besoin d’assistance avec vos identifiants ? Rapprochez-vous de votre agent VinNeem.' : 'Need assistance with your credentials? Please reach out to your managing VinNeem agent.')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
