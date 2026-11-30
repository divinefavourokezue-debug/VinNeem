import React, { useState } from 'react';
import { X, ShieldCheck, Lock, Mail } from 'lucide-react';
import { useI18n } from '../services/i18n';
import { storageService } from '../services/storage';
import {
  verifyPassword,
  verifyPrimaryAdminViaApi,
  checkLoginThrottle,
  recordLoginFailure,
  clearLoginFailures
} from '../utils/security';
import { CurrentUserSession } from '../types';

interface AdminGatewayModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (session: CurrentUserSession) => void;
}

export const AdminGatewayModal: React.FC<AdminGatewayModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const { t, lang } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const throttle = checkLoginThrottle('admin-gateway');
    if (throttle.blocked) {
      setError(
        lang === 'fr'
          ? `Trop de tentatives. Réessayez dans ${throttle.remainingSeconds}s.`
          : `Too many failed attempts. Please wait ${throttle.remainingSeconds}s.`
      );
      return;
    }

    const clean = email.trim().toLowerCase();
    const cleanPass = password.trim();

    setIsVerifying(true);
    try {
      // 1. Verify Master / Primary Admin Credentials Server-Side
      const adminAuth = await verifyPrimaryAdminViaApi(clean, cleanPass, true);
      if (adminAuth.rateLimited) {
        setError(
          lang === 'fr'
            ? `Accès temporairement verrouillé par sécurité. Réessayez dans ${adminAuth.retryAfterSeconds}s.`
            : `Access temporarily locked for security. Try again in ${adminAuth.retryAfterSeconds}s.`
        );
        return;
      }
      if (adminAuth.ok) {
        clearLoginFailures('admin-gateway');
        await storageService.upgradeFirebaseEmailSession(adminAuth.email || clean, cleanPass).catch(() => {});
        const adminSession: CurrentUserSession = {
          role: 'admin',
          id: 'master-admin',
          name: lang === 'fr' ? 'Administrateur Principal' : 'Chief Administrator',
          email: adminAuth.email || clean,
          adminLevel: 'primary',
          authToken: adminAuth.authToken
        };
        onSuccess(adminSession);
        onClose();
        return;
      }

      // 2. Verify Secondary Admin (Sub-Admin) Credentials by Email or Access Code
      await storageService.ensureAuthDirectoryLoaded();
      const matchedSubAdmin = storageService.findSubAdminByIdentifier(clean);
      if (matchedSubAdmin) {
        if (matchedSubAdmin.status === 'suspended') {
          setError(
            lang === 'fr'
              ? 'Ce compte administrateur secondaire a été suspendu par l’Administrateur Principal.'
              : 'This secondary administrator account has been suspended by the Primary Administrator.'
          );
          return;
        }

        const isValid = await verifyPassword(cleanPass, matchedSubAdmin.tempPassword);
        if (isValid) {
          clearLoginFailures('admin-gateway');
          await storageService.upgradeFirebaseEmailSession(matchedSubAdmin.email, cleanPass).catch(() => {});
          const subAdminSession: CurrentUserSession = {
            role: 'admin',
            id: matchedSubAdmin.id,
            name: matchedSubAdmin.name,
            email: matchedSubAdmin.email,
            code: matchedSubAdmin.accessCode,
            adminLevel: 'secondary',
            adminPermissions: matchedSubAdmin.permissions,
            subAdminDetails: matchedSubAdmin
          };
          onSuccess(subAdminSession);
          onClose();
          return;
        }
      }

      const failed = recordLoginFailure('admin-gateway');
      setError(
        failed.blocked
          ? (lang === 'fr'
              ? `Trop de tentatives. Réessayez dans ${failed.remainingSeconds}s.`
              : `Too many failed attempts. Wait ${failed.remainingSeconds}s.`)
          : (lang === 'fr'
              ? 'Identifiants Administrateur invalides. Vérifiez votre email / code d’accès et votre mot de passe.'
              : 'Invalid Administrator credentials. Please verify your email / access code and password.')
      );
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/40 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-emerald-300 overflow-hidden">
        
        {/* Top Header */}
        <div className="px-6 py-5 bg-emerald-950 text-white flex items-center justify-between border-b border-emerald-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-900 border border-emerald-700 rounded-xl">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">{t('adminTitle')}</h3>
              <p className="text-[10px] text-emerald-400 uppercase font-semibold tracking-wider">
                {t('adminGatewayDesc')}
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
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-xs font-medium">
              {error}
            </div>
          )}

          <p className="text-xs text-emerald-800 font-medium mb-5 bg-emerald-50/60 p-3 rounded-2xl border border-emerald-200/80 leading-relaxed">
            {lang === 'fr'
              ? 'Accès réservé à l’Administrateur Principal et aux Administrateurs Secondaires autorisés (via Email ou Code ADM-xxxxxx).'
              : 'Access restricted to Primary Administrator and authorized Secondary Administrators (via Email or ADM-xxxxxx code).'}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-modal-email" className="block text-xs font-bold text-emerald-950 mb-1">
                {lang === 'fr' ? 'Email ou Code d’Accès Admin' : 'Admin Email or Access Code'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                <input
                  id="admin-modal-email"
                  name="email"
                  autoComplete="username"
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  placeholder={lang === 'fr' ? 'email@vinneem.com ou ADM-123456' : 'email@vinneem.com or ADM-123456'}
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950 cursor-text relative z-10"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-modal-password" className="block text-xs font-bold text-emerald-950 mb-1">
                {lang === 'fr' ? 'Mot de Passe de Sécurité' : 'Security Password'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                <input
                  id="admin-modal-password"
                  name="password"
                  autoComplete="current-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  placeholder="••••••••••••"
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950 cursor-text relative z-10"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isVerifying}
                className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{isVerifying ? (lang === 'fr' ? 'Vérification...' : 'Verifying...') : t('signInBtn')}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
