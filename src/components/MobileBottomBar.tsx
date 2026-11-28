import React from 'react';
import { CurrentUserSession } from '../types';
import { useI18n } from '../services/i18n';
import { Home, Building2, ShieldCheck, KeyRound, Globe, LogOut, User, Cloud, RefreshCw, AlertCircle } from 'lucide-react';
import { storageService, subscribeToStore } from '../services/storage';
import { useEffect, useState } from 'react';

interface MobileBottomBarProps {
  currentSession: CurrentUserSession | null;
  activeView: 'home' | 'properties' | 'admin' | 'agent' | 'tenant';
  onNavigate: (view: 'home' | 'properties' | 'admin' | 'agent' | 'tenant') => void;
  onOpenAuth: (defaultTab?: 'agent' | 'tenant') => void;
  onOpenAdminAuth: () => void;
  onSignOut: () => void;
}

export const MobileBottomBar: React.FC<MobileBottomBarProps> = ({
  currentSession,
  activeView,
  onNavigate,
  onOpenAuth,
  onOpenAdminAuth,
  onSignOut
}) => {
  const { lang, setLang } = useI18n();
  const [syncStatus, setSyncStatus] = useState(storageService.getSyncStatus());

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setSyncStatus(storageService.getSyncStatus());
    });
    return unsub;
  }, []);

  const isQuotaExceeded = syncStatus.lastSyncError?.includes('resource-exhausted') || syncStatus.lastSyncError?.includes('Quota exceeded');

  // Determine role hub action based on user session
  const handleRoleHubClick = () => {
    if (!currentSession) {
      onOpenAuth('tenant');
      return;
    }
    if (currentSession.role === 'admin') {
      onNavigate('admin');
    } else if (currentSession.role === 'agent') {
      onNavigate('agent');
    } else if (currentSession.role === 'tenant') {
      onNavigate('tenant');
    } else {
      // General client/member
      onNavigate('properties');
    }
  };

  const getRoleHubDetails = () => {
    if (!currentSession) {
      return {
        label: lang === 'fr' ? 'Connexion' : 'Sign In',
        icon: User,
        isActive: false
      };
    }
    switch (currentSession.role) {
      case 'admin':
        return {
          label: 'Admin',
          icon: ShieldCheck,
          isActive: activeView === 'admin'
        };
      case 'agent':
        return {
          label: 'Agent',
          icon: Building2,
          isActive: activeView === 'agent'
        };
      case 'tenant':
        return {
          label: lang === 'fr' ? 'Locataire' : 'Tenant',
          icon: KeyRound,
          isActive: activeView === 'tenant'
        };
      default:
        return {
          label: lang === 'fr' ? 'Mon Espace' : 'My Hub',
          icon: User,
          isActive: false
        };
    }
  };

  const roleHub = getRoleHubDetails();
  const RoleIcon = roleHub.icon;

  return (
    <nav
      aria-label="Navigation mobile"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-lg border-t border-emerald-200/90 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] md:hidden"
    >
      <div className="grid grid-cols-5 items-center h-16 max-w-md mx-auto px-1.5">
        {/* Tab 1: Home */}
        <button
          onClick={() => onNavigate('home')}
          className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors relative ${
            activeView === 'home' ? 'text-emerald-950 font-bold' : 'text-gray-500 hover:text-emerald-900 font-medium'
          }`}
          title={lang === 'fr' ? 'Accueil' : 'Home'}
        >
          <Home className={`w-5 h-5 transition-transform ${activeView === 'home' ? 'scale-110 text-emerald-900' : ''}`} />
          <span className="text-[10px] mt-1 tracking-tight">
            {lang === 'fr' ? 'Accueil' : 'Home'}
          </span>
          {activeView === 'home' && (
            <span className="absolute top-1.5 w-1.5 h-1.5 rounded-full bg-emerald-900" />
          )}
        </button>

        {/* Tab 2: Properties Catalog */}
        <button
          onClick={() => onNavigate('properties')}
          className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors relative ${
            activeView === 'properties' ? 'text-emerald-950 font-bold' : 'text-gray-500 hover:text-emerald-900 font-medium'
          }`}
          title={lang === 'fr' ? 'Catalogue Biens' : 'Properties'}
        >
          <Building2 className={`w-5 h-5 transition-transform ${activeView === 'properties' ? 'scale-110 text-emerald-900' : ''}`} />
          <span className="text-[10px] mt-1 tracking-tight">
            {lang === 'fr' ? 'Biens' : 'Catalog'}
          </span>
          {activeView === 'properties' && (
            <span className="absolute top-1.5 w-1.5 h-1.5 rounded-full bg-emerald-900" />
          )}
        </button>

        {/* Tab 3: Admin Portal Gateway */}
        <button
          onClick={() => {
            if (currentSession?.role === 'admin') {
              onNavigate('admin');
            } else {
              onOpenAdminAuth();
            }
          }}
          className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors relative ${
            activeView === 'admin' ? 'text-emerald-950 font-black' : 'text-gray-500 hover:text-emerald-900 font-medium'
          }`}
          title={lang === 'fr' ? 'Poste Admin' : 'Admin Hub'}
        >
          <div className={`p-1 rounded-xl transition-all ${activeView === 'admin' ? 'bg-emerald-100 text-emerald-950 ring-2 ring-emerald-600' : ''}`}>
            <ShieldCheck className={`w-5 h-5 transition-transform ${activeView === 'admin' ? 'scale-110 text-emerald-900' : 'text-emerald-700'}`} />
          </div>
          <span className={`text-[10px] mt-0.5 tracking-tight ${activeView === 'admin' ? 'font-black text-emerald-950' : 'font-semibold text-emerald-800'}`}>
            Admin
          </span>
          {activeView === 'admin' && (
            <span className="absolute top-1.5 w-1.5 h-1.5 rounded-full bg-emerald-900" />
          )}
        </button>

        {/* Tab 4: Role Hub / My Space */}
        <button
          onClick={handleRoleHubClick}
          className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors relative ${
            roleHub.isActive ? 'text-emerald-950 font-bold' : 'text-gray-500 hover:text-emerald-900 font-medium'
          }`}
          title={roleHub.label}
        >
          <RoleIcon className={`w-5 h-5 transition-transform ${roleHub.isActive ? 'scale-110 text-emerald-900' : ''}`} />
          <span className="text-[10px] mt-1 tracking-tight truncate max-w-[65px]">
            {roleHub.label}
          </span>
          {roleHub.isActive && (
            <span className="absolute top-1.5 w-1.5 h-1.5 rounded-full bg-emerald-900" />
          )}
        </button>

        {/* Tab 5: Language Switcher or Sign Out */}
        {currentSession ? (
          <button
            onClick={onSignOut}
            className="flex flex-col items-center justify-center h-full min-h-[44px] text-rose-600 hover:text-rose-700 transition-colors"
            title={lang === 'fr' ? 'Déconnexion' : 'Sign Out'}
          >
            <LogOut className="w-5 h-5" />
            <span className="text-[10px] mt-1 tracking-tight font-medium">
              {lang === 'fr' ? 'Quitter' : 'Exit'}
            </span>
          </button>
        ) : (
          <button
            onClick={() => setLang(lang === 'en' ? 'fr' : 'en')}
            className="flex flex-col items-center justify-center h-full min-h-[44px] text-gray-700 hover:text-black transition-colors"
            title={lang === 'en' ? 'Passer en Français' : 'Switch to English'}
          >
            <div className="flex items-center gap-1">
              <Globe className="w-4 h-4 text-gray-600" />
              <span className="text-[10px] font-black uppercase text-black bg-gray-100 px-1 py-0.5 rounded-md border border-gray-300">
                {lang === 'en' ? 'FR' : 'EN'}
              </span>
            </div>
            <span className="text-[10px] mt-1 tracking-tight font-medium">
              {lang === 'fr' ? 'Langue' : 'Language'}
            </span>
          </button>
        )}
      </div>
    </nav>
  );
};
