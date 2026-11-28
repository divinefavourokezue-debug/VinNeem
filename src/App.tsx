/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  storageService,
  subscribeToStore
} from './services/storage';
import { verifyAdminTokenViaApi } from './utils/security';
import { useI18n } from './services/i18n';
import {
  Agent,
  Tenant,
  Property,
  PaymentRecord,
  PromoBanner,
  MaintenanceTicket,
  OnboardingInquiry,
  CurrentUserSession,
  SubAdmin
} from './types';
import { Navbar } from './components/Navbar';
import { MobileBottomBar } from './components/MobileBottomBar';
import { LoginPage } from './components/LoginPage';
import { PromoSlider } from './components/PromoSlider';
import { TiltCard } from './components/TiltCard';
import { LiveBackground } from './components/LiveBackground';
import { LiquidButton } from './components/ui/liquid-glass-button';
import { AuthModal } from './components/AuthModal';
import { AdminGatewayModal } from './components/AdminGatewayModal';
import { ContactAdminModal } from './components/ContactAdminModal';
import { AdminDashboard } from './components/AdminDashboard';
import { AgentDashboard } from './components/AgentDashboard';
import { TenantPortal } from './components/TenantPortal';
import { PropertyDirectory } from './components/PropertyDirectory';
import { PropertyDetailModal } from './components/PropertyDetailModal';
import { ReceiptModal } from './components/ReceiptModal';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import {
  ShieldCheck,
  Building2,
  KeyRound,
  ArrowRight,
  PhoneCall,
  CheckCircle2
} from 'lucide-react';

export default function App() {
  const { lang, t } = useI18n();

  // Global reactive state
  const [agents, setAgents] = useState<Agent[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [promos, setPromos] = useState<PromoBanner[]>([]);
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [inquiries, setInquiries] = useState<OnboardingInquiry[]>([]);
  const [subAdmins, setSubAdmins] = useState<SubAdmin[]>([]);
  const [currentSession, setCurrentSession] = useState<CurrentUserSession | null>(null);

  // Active view navigation: 'home' | 'properties' | 'admin' | 'agent' | 'tenant'
  const [activeView, setActiveView] = useState<'home' | 'properties' | 'admin' | 'agent' | 'tenant'>('home');

  // Modal dialog states
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalRole, setAuthModalRole] = useState<'agent' | 'tenant'>('agent');
  const [adminGatewayOpen, setAdminGatewayOpen] = useState(false);
  const [contactAdminOpen, setContactAdminOpen] = useState(false);
  const [selectedPropertyDetail, setSelectedPropertyDetail] = useState<Property | null>(null);
  const [selectedReceiptPayment, setSelectedReceiptPayment] = useState<PaymentRecord | null>(null);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  // Sync state from storage
  const syncStore = () => {
    setAgents(storageService.getAgents());
    setProperties(storageService.getProperties());
    setTenants(storageService.getTenants());
    setPayments(storageService.getPayments());
    setPromos(storageService.getPromos());
    setTickets(storageService.getTickets());
    setInquiries(storageService.getInquiries());
    const latestSubAdmins = storageService.getSubAdmins();
    setSubAdmins(latestSubAdmins);

    const session = storageService.getSession();
    if (session?.role === 'admin' && session.adminLevel === 'secondary' && session.id !== 'master-admin') {
      const liveSubAdmin = latestSubAdmins.find((sa) => sa.id === session.id);
      if (liveSubAdmin) {
        if (liveSubAdmin.status === 'suspended') {
          storageService.setSession(null);
          setCurrentSession(null);
          setActiveView('home');
          showToast(
            lang === 'fr'
              ? 'Votre compte administrateur secondaire a été suspendu.'
              : 'Your secondary administrator account has been suspended.'
          );
          return;
        }
        const permsChanged =
          JSON.stringify(liveSubAdmin.permissions) !== JSON.stringify(session.adminPermissions) ||
          liveSubAdmin.name !== session.name;
        if (permsChanged) {
          const updatedSession: CurrentUserSession = {
            ...session,
            name: liveSubAdmin.name,
            email: liveSubAdmin.email,
            code: liveSubAdmin.accessCode,
            adminPermissions: liveSubAdmin.permissions,
            subAdminDetails: liveSubAdmin
          };
          localStorage.setItem('vinneem_session_v3', JSON.stringify(updatedSession));
          setCurrentSession(updatedSession);
          return;
        }
      }
    }
    setCurrentSession(session);
  };

  useEffect(() => {
    syncStore();

    // Verify Primary Admin server-signed session token on boot to prevent localStorage forgery
    const existing = storageService.getSession();
    if (existing?.role === 'admin' && (existing.id === 'master-admin' || existing.adminLevel === 'primary' || !existing.adminLevel)) {
      if (!existing.authToken) {
        storageService.setSession(null);
        setCurrentSession(null);
      } else {
        verifyAdminTokenViaApi(existing.authToken).then((valid) => {
          if (!valid) {
            storageService.setSession(null);
            setCurrentSession(null);
            showToast(
              lang === 'fr'
                ? 'Session expirée : veuillez vous reconnecter pour vérifier votre accès administrateur.'
                : 'Session expired: please sign in again to verify administrator access.'
            );
          }
        });
      }
    }

    const unsubscribeStore = subscribeToStore(() => {
      syncStore();
    });
    return () => {
      unsubscribeStore();
    };
  }, []);

  // Scroll tracking for luxury background zoom-in effect
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setScrollY(window.scrollY);
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Always take user straight to the home page upon login or signup
  const handleAuthSuccess = (session: CurrentUserSession) => {
    storageService.setSession(session);
    storageService.startAuthenticatedSync().catch(() => {});
    setCurrentSession(session);
    setActiveView('home');
  };

  const handleSignOut = () => {
    storageService.setSession(null);
    setCurrentSession(null);
    setActiveView('home');
  };



  // Mandatory Authentication Gate: All visitors must sign up or log in first
  if (!currentSession) {
    return (
      <div className="min-h-screen bg-[#f0fdf4]">
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-emerald-950 text-white px-5 py-3.5 rounded-2xl shadow-2xl border border-emerald-400 text-xs font-bold flex items-center gap-2.5 animate-in slide-in-from-bottom-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}
        <LoginPage 
          onSuccess={handleAuthSuccess} 
          onOpenPrivacy={() => setPrivacyModalOpen(true)} 
        />
        <PrivacyPolicyModal
          isOpen={privacyModalOpen}
          onClose={() => setPrivacyModalOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col text-emerald-950 font-sans antialiased selection:bg-emerald-200 selection:text-emerald-950 relative overflow-x-hidden">
      {/* Live Animated Background with Faded Faceted Emerald Wallpaper & Interactive Light Refraction */}
      <LiveBackground 
        scrollY={scrollY} 
        wallpaperOpacity={0.60} 
        wallpaperSrc="/assets/aistudio/image_2aacb055.png" 
      />

      <div className="relative z-10 flex flex-col min-h-screen">
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-emerald-950 text-white px-5 py-3.5 rounded-2xl shadow-2xl border border-emerald-400 text-xs font-bold flex items-center gap-2.5 animate-in slide-in-from-bottom-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

      {/* Universal Top Navigation */}
      <Navbar
        currentSession={currentSession}
        activeView={activeView}
        onNavigate={(view) => setActiveView(view)}
        onOpenAuth={(role) => {
          setAuthModalRole(role || 'agent');
          setAuthModalOpen(true);
        }}
        onOpenAdminAuth={() => setAdminGatewayOpen(true)}
        onOpenContactAdmin={() => setContactAdminOpen(true)}
        onSignOut={handleSignOut}
      />

      {/* Main Content Area */}
      <main className="flex-1 pb-20 md:pb-8">
        
        {/* VIEW 1: HOME LANDING & CONNECTION CENTER */}
        {activeView === 'home' && (
          <div className="space-y-10 sm:space-y-14 pb-16 animate-in fade-in pt-0">

            {/* Promo Slider Banner - Full Width Edge-to-Edge Attached to Top Navbar Header */}
            <div className="w-full">
              <PromoSlider
                banners={promos}
                onActionClick={(action) => {
                  if (action === 'explore_properties' || action === 'rentals') setActiveView('properties');
                  else if (action === 'contact_admin') setContactAdminOpen(true);
                }}
              />
            </div>



            {/* Hierarchical Access Architecture Section */}
            <div className="w-full px-4 sm:px-6">
              <div className="text-center max-w-3xl mx-auto space-y-3 mb-8 sm:mb-12">
                <span className="text-[10px] sm:text-[11px] font-bold text-emerald-300 bg-emerald-950/85 backdrop-blur-sm px-3.5 py-1.5 rounded-full border border-emerald-700/60 uppercase tracking-widest inline-block shadow-sm">
                  {t('frameworkTitle')}
                </span>
                <h2 className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-tight">
                  {t('frameworkSubtitle')}
                </h2>
                <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed font-medium max-w-2xl mx-auto">
                  {t('frameworkDesc')}
                </p>
              </div>

              {/* 3 Step Architecture Diagram - 3D Perspective Tilt & Liquid Glass Sheen */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 w-full items-stretch">
                
                {/* Level 1: Master Admin with 3D Tilt & Glass Sheen */}
                <TiltCard
                  style={{
                    backgroundImage: 'url(/assets/aistudio/image_9fd5dba3.png)',
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                  className="w-full p-5 sm:p-7 rounded-3xl border-2 border-black shadow-[0_10px_30px_rgba(0,0,0,0.18)] hover:shadow-[0_20px_40px_rgba(0,0,0,0.28)] flex flex-col justify-between transition-all min-h-[300px] overflow-hidden"
                >
                  <div className="space-y-3.5">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/95 backdrop-blur-sm border-2 border-black text-black flex items-center justify-center font-bold shadow-xs">
                      <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6 text-black" />
                    </div>
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-950 block mb-1">
                        {t('level01')}
                      </span>
                      <h3 className="font-display font-extrabold text-black text-base sm:text-lg">{t('level1Title')}</h3>
                    </div>
                    <p className="text-xs text-neutral-900 font-semibold leading-relaxed">
                      {t('level1Desc')}
                    </p>
                  </div>
                  <div className="pt-3.5 mt-3 border-t-2 border-black/15">
                    <LiquidButton
                      variant="emerald"
                      size="sm"
                      onClick={() => setAdminGatewayOpen(true)}
                      className="w-full flex items-center justify-center gap-1.5 shadow-md"
                    >
                      <ShieldCheck className="w-4 h-4 text-emerald-950" />
                      <span className="text-emerald-950 font-black">
                        {lang === 'fr' ? 'Accès Administration' : 'Admin Gateway'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-emerald-950 stroke-[2.5]" />
                    </LiquidButton>
                  </div>
                </TiltCard>

                {/* Level 2: Agent with 3D Tilt & Glass Sheen */}
                <TiltCard
                  style={{
                    backgroundImage: 'url(/assets/aistudio/image_9fd5dba3.png)',
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                  className="w-full p-5 sm:p-7 rounded-3xl border-2 border-black shadow-[0_10px_30px_rgba(0,0,0,0.18)] hover:shadow-[0_20px_40px_rgba(0,0,0,0.28)] flex flex-col justify-between transition-all min-h-[300px] overflow-hidden"
                >
                  <div className="space-y-3.5">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/95 backdrop-blur-sm border-2 border-black text-black flex items-center justify-center font-bold shadow-xs">
                      <Building2 className="w-5 h-5 sm:w-6 sm:h-6 text-black" />
                    </div>
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-950 block mb-1">
                        {t('level02')}
                      </span>
                      <h3 className="font-display font-extrabold text-black text-base sm:text-lg">{t('level2Title')}</h3>
                    </div>
                    <p className="text-xs text-neutral-900 font-semibold leading-relaxed">
                      {t('level2Desc')}
                    </p>
                  </div>
                  <div className="pt-3.5 mt-3 border-t-2 border-black/15">
                    <LiquidButton
                      variant="emerald"
                      size="sm"
                      onClick={() => {
                        setAuthModalRole('agent');
                        setAuthModalOpen(true);
                      }}
                      className="w-full flex items-center justify-center gap-1.5 shadow-md"
                    >
                      <span className="text-emerald-950 font-black">{t('agentPortalBtn')}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-emerald-950 stroke-[2.5]" />
                    </LiquidButton>
                  </div>
                </TiltCard>

                {/* Level 3: Tenant with 3D Tilt & Glass Sheen */}
                <TiltCard
                  style={{
                    backgroundImage: 'url(/assets/aistudio/image_9fd5dba3.png)',
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                  className="w-full p-5 sm:p-7 rounded-3xl border-2 border-black shadow-[0_10px_30px_rgba(0,0,0,0.18)] hover:shadow-[0_20px_40px_rgba(0,0,0,0.28)] flex flex-col justify-between transition-all min-h-[300px] overflow-hidden"
                >
                  <div className="space-y-3.5">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/95 backdrop-blur-sm border-2 border-black text-black flex items-center justify-center font-bold shadow-xs">
                      <KeyRound className="w-5 h-5 sm:w-6 sm:h-6 text-black" />
                    </div>
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-950 block mb-1">
                        {t('level03')}
                      </span>
                      <h3 className="font-display font-extrabold text-black text-base sm:text-lg">{t('level3Title')}</h3>
                    </div>
                    <p className="text-xs text-neutral-900 font-semibold leading-relaxed">
                      {t('level3Desc')}
                    </p>
                  </div>
                  <div className="pt-3.5 mt-3 border-t-2 border-black/15">
                    <LiquidButton
                      variant="emerald"
                      size="sm"
                      onClick={() => {
                        setAuthModalRole('tenant');
                        setAuthModalOpen(true);
                      }}
                      className="w-full flex items-center justify-center gap-1.5 shadow-md"
                    >
                      <span className="text-emerald-950 font-black">{t('tenantPortalBtn')}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-emerald-950 stroke-[2.5]" />
                    </LiquidButton>
                  </div>
                </TiltCard>
              </div>
            </div>

          </div>
        )}

        {/* VIEW 2: PROPERTY DIRECTORY */}
        {activeView === 'properties' && (
          <PropertyDirectory
            properties={properties}
            currentSession={currentSession}
            onSelectProperty={(prop) => setSelectedPropertyDetail(prop)}
            onOpenContactAdmin={() => setContactAdminOpen(true)}
            onNavigateHome={() => setActiveView('home')}
          />
        )}

        {/* VIEW 3: ADMIN DASHBOARD */}
        {activeView === 'admin' && currentSession?.role === 'admin' && (
          <AdminDashboard
            agents={agents}
            inquiries={inquiries}
            properties={properties}
            promos={promos}
            subAdmins={subAdmins}
            currentSession={currentSession}
            onShowToast={showToast}
            onNavigateHome={() => setActiveView('home')}
          />
        )}

        {/* VIEW 4: AGENT WORKSPACE */}
        {activeView === 'agent' && currentSession?.role === 'agent' && (
          <AgentDashboard
            currentSession={currentSession}
            agents={agents}
            tenants={tenants}
            properties={properties}
            payments={payments}
            onShowToast={showToast}
            onOpenReceipt={(pay) => setSelectedReceiptPayment(pay)}
            onNavigateHome={() => setActiveView('home')}
            onLoginAsTenant={(tenant) => {
              const session: CurrentUserSession = {
                role: 'tenant',
                id: tenant.id,
                name: tenant.name,
                email: tenant.email,
                code: tenant.tenantCode,
                tenantDetails: tenant
              };
              storageService.setSession(session);
              setCurrentSession(session);
              setActiveView('tenant');
              showToast(lang === 'fr' ? `Connecté au portail de ${tenant.name}` : `Logged into ${tenant.name}'s Portal`);
            }}
          />
        )}

        {/* VIEW 5: TENANT PORTAL */}
        {activeView === 'tenant' && currentSession?.role === 'tenant' && (
          <TenantPortal
            currentSession={currentSession}
            tenants={tenants}
            properties={properties}
            payments={payments}
            tickets={tickets}
            onShowToast={showToast}
            onOpenReceipt={(pay) => setSelectedReceiptPayment(pay)}
            onNavigateHome={() => setActiveView('home')}
          />
        )}

      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-emerald-200 py-8 mt-16 text-center text-xs text-emerald-700 font-medium w-full">
        <div className="w-full px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs">
              V
            </div>
            <span className="font-bold text-emerald-950">{t('appName')}</span>
            <span>{t('footerRights')}</span>
          </div>
          <div className="flex items-center gap-4 text-emerald-800">
            <button
              type="button"
              onClick={() => setPrivacyModalOpen(true)}
              className="hover:text-emerald-950 font-bold underline-offset-4 hover:underline cursor-pointer transition-colors"
            >
              {t('privacyPolicy')}
            </button>
            <span aria-hidden="true" className="text-emerald-400">·</span>
            <a
              href={`https://wa.me/22602569646?text=${encodeURIComponent(lang === 'fr' ? 'Bonjour Administration VinNeem' : 'Hello VinNeem Administration')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-950 font-bold transition-colors"
            >
              {t('contactAdminBtn')}
            </a>
          </div>
        </div>
      </footer>
      </div>

      {/* Mobile Sticky Bottom Tab Bar */}
      <MobileBottomBar
        currentSession={currentSession}
        activeView={activeView}
        onNavigate={(view) => setActiveView(view)}
        onOpenAuth={(role) => {
          setAuthModalRole(role || 'agent');
          setAuthModalOpen(true);
        }}
        onOpenAdminAuth={() => setAdminGatewayOpen(true)}
        onSignOut={handleSignOut}
      />

      {/* Modals */}
      <AuthModal
        isOpen={authModalOpen}
        role={authModalRole}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(session) => {
          handleAuthSuccess(session);
          if (session.role === 'agent') setActiveView('agent');
          if (session.role === 'tenant') setActiveView('tenant');
        }}
      />

      <AdminGatewayModal
        isOpen={adminGatewayOpen}
        onClose={() => setAdminGatewayOpen(false)}
        onSuccess={(session) => {
          handleAuthSuccess(session);
          setActiveView('admin');
        }}
      />

      <ContactAdminModal
        isOpen={contactAdminOpen}
        onClose={() => setContactAdminOpen(false)}
        onShowToast={showToast}
      />

      <PropertyDetailModal
        property={selectedPropertyDetail}
        onClose={() => setSelectedPropertyDetail(null)}
        onOpenContactAdmin={() => setContactAdminOpen(true)}
      />

      <ReceiptModal
        payment={selectedReceiptPayment}
        onClose={() => setSelectedReceiptPayment(null)}
      />

      <PrivacyPolicyModal
        isOpen={privacyModalOpen}
        onClose={() => setPrivacyModalOpen(false)}
      />
    </div>
  );
}
