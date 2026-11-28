import React from 'react';
import { CurrentUserSession } from '../types';
import { useI18n } from '../services/i18n';
import { Building2, ShieldCheck, KeyRound, LogOut, Home } from 'lucide-react';

interface NavbarProps {
  currentSession: CurrentUserSession | null;
  activeView: 'home' | 'properties' | 'admin' | 'agent' | 'tenant';
  onNavigate: (view: 'home' | 'properties' | 'admin' | 'agent' | 'tenant') => void;
  onOpenAuth: (defaultTab?: 'agent' | 'tenant') => void;
  onOpenAdminAuth: () => void;
  onOpenContactAdmin: () => void;
  onSignOut: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentSession,
  activeView,
  onNavigate,
  onOpenAuth,
  onOpenAdminAuth,
  onSignOut,
}) => {
  const { lang, t, setLang } = useI18n();

  // Helper for initial letters
  const getInitials = (name?: string) => {
    if (!name) return 'U';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-emerald-200 shadow-2xs">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-6">
        
        {/* Brand Identity - Mobile Compact */}
        <div
          className="flex items-center gap-2 sm:gap-3 cursor-pointer select-none group shrink-0"
          onClick={() => onNavigate('home')}
          title="VinNeem Prestige & Escrow"
        >
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden border-3 border-emerald-600 shadow-[0_6px_24px_rgba(6,78,59,0.3)] group-hover:scale-105 transition-transform shrink-0 bg-white flex items-center justify-center">
            <img
              src="/assets/aistudio/Logo_circulaire_vert_VinNeem_minimaliste__1__ac14b819.png"
              alt="VinNeem Logo"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex flex-col">
            <span className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-emerald-950 leading-none group-hover:text-emerald-800 transition-colors">
              VinNeem
            </span>
            <span className="hidden sm:block text-xs uppercase tracking-widest text-emerald-700/90 font-bold mt-1.5">
              Prestige & Escrow
            </span>
          </div>
        </div>

        {/* Right side Actions & Session */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* Back to Homepage Button (Adaptive: icon on mobile, text on tablet+) */}
          {activeView !== 'home' && (
            <button
              onClick={() => onNavigate('home')}
              className="flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-black font-extrabold text-xs transition-colors shadow-2xs cursor-pointer min-h-[38px]"
              title={lang === 'fr' ? "Retour à l'Accueil" : "Return to Home Page"}
            >
              <Home className="w-3.5 h-3.5 text-black shrink-0" />
              <span className="hidden sm:inline">{lang === 'fr' ? "Accueil" : "Home"}</span>
            </button>
          )}

          {/* Universal Admin Portal Button (Always accessible on all screen sizes) */}
          {currentSession?.role === 'admin' ? (
            activeView !== 'admin' && (
              <button
                onClick={() => onNavigate('admin')}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-emerald-950 hover:bg-emerald-900 text-white font-extrabold text-xs transition-colors shadow-xs border border-emerald-700 min-h-[38px] cursor-pointer"
                title={lang === 'fr' ? 'Accéder au Poste Admin' : 'Open Admin Hub'}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="hidden sm:inline">{lang === 'fr' ? 'Poste Admin' : 'Admin Hub'}</span>
                <span className="sm:hidden">Admin</span>
              </button>
            )
          ) : (
            <button
              onClick={onOpenAdminAuth}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border-2 border-emerald-800 bg-emerald-950 hover:bg-emerald-900 text-white font-extrabold text-xs transition-colors shadow-2xs min-h-[38px] cursor-pointer"
              title={lang === 'fr' ? 'Accès Portail Administrateur' : 'Admin Portal Gateway'}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Admin</span>
            </button>
          )}

          {currentSession?.role === 'agent' && activeView !== 'agent' && (
            <button
              onClick={() => onNavigate('agent')}
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs transition-colors shadow-xs"
            >
              <Building2 className="w-3.5 h-3.5 text-emerald-300" />
              <span>{lang === 'fr' ? 'Espace Agent' : 'Agent Hub'}</span>
            </button>
          )}

          {currentSession?.role === 'tenant' && activeView !== 'tenant' && (
            <button
              onClick={() => onNavigate('tenant')}
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs transition-colors shadow-xs"
            >
              <KeyRound className="w-3.5 h-3.5 text-emerald-300" />
              <span>{lang === 'fr' ? 'Espace Locataire' : 'Tenant Hub'}</span>
            </button>
          )}

          {currentSession?.role === 'client' && (
            <div className="hidden lg:flex items-center gap-1.5">
              <button
                onClick={() => onOpenAuth('agent')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-950 font-bold text-xs transition-colors shadow-2xs"
                title={lang === 'fr' ? 'Accès Agent avec code' : 'Agent Access with code'}
              >
                <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                <span>{lang === 'fr' ? 'Portail Agent' : 'Agent Portal'}</span>
              </button>
              <button
                onClick={() => onOpenAuth('tenant')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-950 font-bold text-xs transition-colors shadow-2xs"
                title={lang === 'fr' ? 'Accès Locataire avec code' : 'Tenant Access with code'}
              >
                <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
                <span>{lang === 'fr' ? 'Portail Locataire' : 'Tenant Portal'}</span>
              </button>
            </div>
          )}

          {/* EN/FR Language Toggle Button */}
          <button
            onClick={() => setLang(lang === 'en' ? 'fr' : 'en')}
            className="px-2.5 py-1.5 rounded-lg bg-black text-white font-bold text-[11px] transition-colors shadow-2xs hover:bg-neutral-800 shrink-0 min-h-[36px] flex items-center justify-center"
            title={lang === 'en' ? 'Passer en Français' : 'Switch to English'}
          >
            {lang === 'en' ? 'FR' : 'EN'}
          </button>

          {/* User Session Badge */}
          {currentSession ? (
            <div className="flex items-center gap-1.5 sm:gap-2.5 pl-1.5 sm:pl-3 border-l border-emerald-200">
              {/* Mobile Avatar (under 640px) */}
              <div
                className="flex sm:hidden w-8 h-8 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-600 font-bold text-xs items-center justify-center shrink-0 shadow-2xs"
                title={`${currentSession.name} (${currentSession.role})`}
              >
                {getInitials(currentSession.name)}
              </div>

              {/* Desktop Name & Role (640px and up) */}
              <div className="hidden sm:flex flex-col text-right">
                <span className="text-xs font-bold text-emerald-950 max-w-[130px] md:max-w-[160px] truncate leading-tight">
                  {currentSession.name}
                </span>
                <span className="text-[10px] text-emerald-700 uppercase font-bold tracking-wider">
                  {currentSession.role === 'admin'
                    ? (currentSession.id === 'master-admin' || currentSession.adminLevel === 'primary' || !currentSession.adminLevel
                        ? (lang === 'fr' ? 'Admin Principal' : 'Primary Admin')
                        : (lang === 'fr' ? 'Admin Secondaire' : 'Secondary Admin'))
                    : currentSession.role === 'agent'
                    ? 'Agent'
                    : currentSession.role === 'tenant'
                    ? (lang === 'fr' ? 'Locataire' : 'Tenant')
                    : (lang === 'fr' ? 'Client' : 'Client')}
                </span>
              </div>

              {/* Logout Button */}
              <button
                onClick={onSignOut}
                className="p-1.5 sm:p-2 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors shrink-0 min-h-[36px] min-w-[36px] flex items-center justify-center"
                title={t('signOut')}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 pl-1.5 border-l border-emerald-200">
              <button
                onClick={() => onOpenAuth('tenant')}
                className="px-2.5 py-1.5 rounded-xl border border-emerald-300 text-emerald-950 text-xs font-bold hover:bg-emerald-50 transition-colors min-h-[36px] cursor-pointer"
              >
                {lang === 'fr' ? 'Connexion' : 'Sign In'}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
