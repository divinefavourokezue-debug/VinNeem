import React, { useState } from 'react';
import { useI18n } from '../services/i18n';
import { Lock, Mail, Eye, EyeOff, Building2, User, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { storageService } from '../services/storage';
import { CurrentUserSession, RegisteredUser, Agent, Tenant } from '../types';
import {
  verifyPassword,
  verifyPrimaryAdminViaApi,
  checkLoginThrottle,
  recordLoginFailure,
  clearLoginFailures
} from '../utils/security';
import heroImage from '../assets/images/luxury_villa_login_1792062744038.jpg';

interface LoginPageProps {
  onSuccess: (session: CurrentUserSession) => void;
  onOpenPrivacy?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess, onOpenPrivacy }) => {
  const { lang, setLang, t } = useI18n();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const switchMode = (newMode: 'login' | 'signup') => {
    setMode(newMode);
    setErrorMessage(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const cleanInput = email.trim();
    const cleanEmail = cleanInput.toLowerCase();
    const cleanPassword = password.trim();
    const digitsOnly = cleanInput.replace(/[^0-9]/g, '');

    if (!cleanInput || !cleanPassword) {
      setErrorMessage(
        lang === 'fr'
          ? 'Veuillez renseigner votre email / code et votre mot de passe.'
          : 'Please enter your email / code and password.'
      );
      return;
    }

    const throttle = checkLoginThrottle('login-page');
    if (throttle.blocked) {
      setErrorMessage(
        lang === 'fr'
          ? `Trop de tentatives échouées. Veuillez patienter ${throttle.remainingSeconds}s avant de réessayer.`
          : `Too many failed attempts. Please wait ${throttle.remainingSeconds}s before trying again.`
      );
      return;
    }

    setIsLoggingIn(true);
    try {
      // 1. Server-Side Primary Admin Check (no password stored in frontend bundle)
      const adminAuth = await verifyPrimaryAdminViaApi(cleanEmail, cleanPassword, false);
      if (adminAuth.rateLimited) {
        setErrorMessage(
          lang === 'fr'
            ? `Accès temporairement verrouillé. Réessayez dans ${adminAuth.retryAfterSeconds}s.`
            : `Access temporarily locked. Try again in ${adminAuth.retryAfterSeconds}s.`
        );
        return;
      }
      if (adminAuth.ok) {
        clearLoginFailures('login-page');
        await storageService.upgradeFirebaseEmailSession(adminAuth.email || cleanEmail, cleanPassword).catch(() => {});
        onSuccess({
          role: 'admin',
          id: 'master-admin',
          name: lang === 'fr' ? 'Administrateur Principal' : 'Chief Administrator',
          email: adminAuth.email || cleanEmail,
          adminLevel: 'primary',
          authToken: adminAuth.authToken
        });
        return;
      }

      // Ensure auth lookup directory is available on new devices
      await storageService.ensureAuthDirectoryLoaded();

      // 1b. Secondary Admin (Sub-Admin) Check (by Email or Access Code)
      const matchedSubAdmin = storageService.findSubAdminByIdentifier(cleanEmail);
      if (matchedSubAdmin) {
        if (matchedSubAdmin.status === 'suspended') {
          setErrorMessage(
            lang === 'fr'
              ? 'Ce compte administrateur secondaire est actuellement suspendu par l’Administrateur Principal.'
              : 'This secondary administrator account is currently suspended by the Primary Administrator.'
          );
          return;
        }

        const isValidSubAdmin = await verifyPassword(cleanPassword, matchedSubAdmin.tempPassword);
        if (isValidSubAdmin) {
          clearLoginFailures('login-page');
          await storageService.upgradeFirebaseEmailSession(matchedSubAdmin.email, cleanPassword).catch(() => {});
          onSuccess({
            role: 'admin',
            id: matchedSubAdmin.id,
            name: matchedSubAdmin.name,
            email: matchedSubAdmin.email,
            code: matchedSubAdmin.accessCode,
            adminLevel: 'secondary',
            adminPermissions: matchedSubAdmin.permissions,
            subAdminDetails: matchedSubAdmin
          });
          return;
        }
      }

    // 2. Agent Check (by Access Code, Email, or Phone)
    const agents = storageService.getAgents();
    const matchedAgent = agents.find((a) => {
      if (a.accessCode.toLowerCase() === cleanEmail) return true;
      if (a.email.toLowerCase() === cleanEmail) return true;
      if (digitsOnly && digitsOnly.length >= 6 && a.phone) {
        const agentDigits = a.phone.replace(/[^0-9]/g, '');
        if (agentDigits.includes(digitsOnly) || digitsOnly.includes(agentDigits)) return true;
      }
      return false;
    });

    if (matchedAgent) {
      if (matchedAgent.status === 'suspended') {
        setErrorMessage(
          lang === 'fr'
            ? 'Ce compte agence est actuellement suspendu par l’administrateur.'
            : 'This agent account is currently suspended by the administrator.'
        );
        return;
      }

      // Check agent tempPassword first, then fallback to registered user hash
      let isValidAgent = await verifyPassword(cleanPassword, matchedAgent.tempPassword);
      if (!isValidAgent) {
        const regUser = storageService.getUsers().find((u) => u.email.toLowerCase() === matchedAgent.email.toLowerCase());
        if (regUser) {
          isValidAgent = await verifyPassword(cleanPassword, regUser.password);
        }
      }

      if (isValidAgent) {
        clearLoginFailures('login-page');
        await storageService.upgradeFirebaseEmailSession(matchedAgent.email, cleanPassword).catch(() => {});
        onSuccess({
          role: 'agent',
          id: matchedAgent.id,
          name: matchedAgent.name,
          email: matchedAgent.email,
          code: matchedAgent.accessCode,
          agentDetails: matchedAgent
        });
        return;
      }
    }

    // 3. Tenant Check (by Tenant Code, Email, or Phone)
    const tenants = storageService.getTenants();
    const matchedTenant = tenants.find((t) => {
      if (t.tenantCode.toLowerCase() === cleanEmail) return true;
      if (t.email.toLowerCase() === cleanEmail) return true;
      if (digitsOnly && digitsOnly.length >= 6) {
        const primaryDigits = (t.phone || '').replace(/[^0-9]/g, '');
        const secondaryDigits = (t.secondaryPhone || '').replace(/[^0-9]/g, '');
        const scDigits = (t.scPhone || '').replace(/[^0-9]/g, '');
        if (
          (primaryDigits && (primaryDigits.includes(digitsOnly) || digitsOnly.includes(primaryDigits))) ||
          (secondaryDigits && (secondaryDigits.includes(digitsOnly) || digitsOnly.includes(secondaryDigits))) ||
          (scDigits && (scDigits.includes(digitsOnly) || digitsOnly.includes(scDigits)))
        ) {
          return true;
        }
      }
      return false;
    });

    if (matchedTenant) {
      if (matchedTenant.status === 'suspended') {
        setErrorMessage(
          lang === 'fr'
            ? 'Ce compte résidant est actuellement suspendu.'
            : 'This resident account is currently suspended.'
        );
        return;
      }

      // Check tenant tempPassword first, then fallback to registered user hash
      let isValidTenant = await verifyPassword(cleanPassword, matchedTenant.tempPassword);
      if (!isValidTenant) {
        const regUser = storageService.getUsers().find((u) => u.email.toLowerCase() === matchedTenant.email.toLowerCase());
        if (regUser) {
          isValidTenant = await verifyPassword(cleanPassword, regUser.password);
        }
      }

      if (isValidTenant) {
        clearLoginFailures('login-page');
        await storageService.upgradeFirebaseEmailSession(matchedTenant.email, cleanPassword).catch(() => {});
        onSuccess({
          role: 'tenant',
          id: matchedTenant.id,
          name: matchedTenant.name,
          email: matchedTenant.email,
          code: matchedTenant.tenantCode,
          tenantDetails: matchedTenant
        });
        return;
      }
    }

    // 4. Registered User Check (Self-signed up clients)
    const registeredUser = storageService.findUserByEmail(cleanEmail);
    if (registeredUser) {
      const isValid = await verifyPassword(cleanPassword, registeredUser.password);
      if (isValid) {
        let agentDetails: Agent | undefined = undefined;
        let tenantDetails: Tenant | undefined = undefined;
        let actualId = registeredUser.id;

        if (registeredUser.role === 'agent') {
          const matched = storageService.getAgents().find(
            (a) => a.email.toLowerCase() === cleanEmail || a.id === registeredUser.id.replace(/^user-/, '')
          );
          if (matched) {
            agentDetails = matched;
            actualId = matched.id;
          }
        } else if (registeredUser.role === 'tenant') {
          const matched = storageService.getTenants().find(
            (t) => t.email.toLowerCase() === cleanEmail || t.id === registeredUser.id.replace(/^user-/, '')
          );
          if (matched) {
            tenantDetails = matched;
            actualId = matched.id;
          }
        }

        clearLoginFailures('login-page');
        await storageService.upgradeFirebaseEmailSession(registeredUser.email, cleanPassword).catch(() => {});
        onSuccess({
          role: registeredUser.role,
          id: actualId,
          name: registeredUser.name,
          email: registeredUser.email,
          code: agentDetails?.accessCode || tenantDetails?.tenantCode,
          agentDetails,
          tenantDetails
        });
        return;
      }
    }

    const failed = recordLoginFailure('login-page');
    setErrorMessage(
      failed.blocked
        ? (lang === 'fr'
            ? `Trop de tentatives infructueuses. Réessayez dans ${failed.remainingSeconds}s.`
            : `Too many failed attempts. Please wait ${failed.remainingSeconds}s.`)
        : (lang === 'fr'
            ? `Identifiants non reconnus pour "${cleanInput}". Veuillez vérifier votre email / code d'accès et mot de passe.`
            : `Unrecognized credentials for "${cleanInput}". Please verify your email / access code and password.`)
    );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (!cleanName) {
      setErrorMessage(lang === 'fr' ? 'Veuillez saisir votre nom complet.' : 'Please enter your full name.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage(lang === 'fr' ? 'Veuillez saisir un email valide.' : 'Please enter a valid email.');
      return;
    }
    if (cleanPassword.length < 6) {
      setErrorMessage(
        lang === 'fr'
          ? 'Le mot de passe doit contenir au moins 6 caractères.'
          : 'Password must be at least 6 characters.'
      );
      return;
    }
    if (cleanPassword !== confirmPassword.trim()) {
      setErrorMessage(
        lang === 'fr'
          ? 'Les mots de passe ne correspondent pas.'
          : 'The passwords do not match.'
      );
      return;
    }

    setIsLoggingIn(true);
    try {
      await storageService.ensureAuthDirectoryLoaded();

      const existing = storageService.findUserByEmail(cleanEmail);
      if (existing) {
        setErrorMessage(
          lang === 'fr'
            ? 'Un compte existe déjà avec cette adresse email.'
            : 'An account with this email already exists.'
        );
        return;
      }

      const newUser: RegisteredUser = {
        id: `user-${Date.now()}`,
        name: cleanName,
        email: cleanEmail,
        password: cleanPassword,
        role: 'client',
        createdAt: new Date().toISOString()
      };
      await storageService.upgradeFirebaseEmailSession(cleanEmail, cleanPassword).catch(() => {});
      await storageService.saveUser(newUser);

      onSuccess({
        role: 'client',
        id: newUser.id,
        name: newUser.name,
        email: newUser.email
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-[#fafafa]">
      {/* Left Pane: Filled Premium Visual Hero */}
      <div className="hidden lg:flex lg:w-1/2 p-6 xl:p-8 flex-col justify-center">
        <div className="relative w-full h-full min-h-[660px] max-h-[860px] rounded-3xl overflow-hidden shadow-2xl border border-neutral-800 bg-neutral-950 flex flex-col justify-between p-8 xl:p-12 text-white">
          {/* Filled Image Background with rich gradient overlay */}
          <div className="absolute inset-0 z-0">
            <img
              src={heroImage}
              alt="Propriété de Luxe VinNeem"
              className="w-full h-full object-cover object-center scale-100 transition-transform duration-1000 hover:scale-105"
            />
            {/* Subtle multi-stop gradient ensuring text readability while letting the luxury villa shine */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/60 pointer-events-none" />
          </div>

          {/* Top Brand Tag inside card */}
          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-4 bg-black/60 backdrop-blur-md px-6 py-3.5 rounded-2xl border border-white/20 shadow-2xl">
              <div className="w-16 h-16 rounded-full overflow-hidden shrink-0 flex items-center justify-center shadow-lg border-2 border-emerald-400/60 bg-white">
                <img
                  src="/assets/aistudio/Logo_circulaire_vert_VinNeem_minimaliste__1__ac14b819.png"
                  alt="VinNeem Logo"
                  className="w-full h-full object-cover"
                />
              </div>
              <span className="font-extrabold text-2xl sm:text-3xl tracking-wide text-white">VinNeem</span>
            </div>

            <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-300 bg-emerald-950/80 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-emerald-500/40 shadow-xs">
              {lang === 'fr' ? 'Immobilier de Prestige' : 'Exclusive Real Estate'}
            </span>
          </div>

          {/* Bottom Headline & Tagline in French */}
          <div className="relative z-10 space-y-4 max-w-xl">
            <div className="inline-block px-3.5 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-white text-[11px] font-bold tracking-wider uppercase">
              {lang === 'fr' ? 'Sélection Privée & Sécurisée' : 'Private & Secure Collection'}
            </div>

            <h1 className="font-display text-4xl xl:text-5xl font-extrabold leading-[1.12] tracking-tight text-white drop-shadow-md">
              {lang === 'fr' ? (
                <>Trouvez Votre Propriété<br />Idéale Dès Aujourd’hui</>
              ) : (
                <>Find Your Perfect<br />Property Today</>
              )}
            </h1>

            <p className="text-sm xl:text-base text-gray-200/90 leading-relaxed font-medium drop-shadow-sm max-w-md">
              {lang === 'fr'
                ? 'Accédez aux résidences d’exception, aux villas contemporaines et aux investissements vérifiés les plus prestigieux.'
                : 'Access exceptional residences, contemporary villas, and verified high-value real estate investments.'}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3 text-xs text-white/70 font-medium">
              <span>2008-2026 © VinNeem</span>
              <span>·</span>
              <span>{lang === 'fr' ? 'Système Sécurisé en Séquestre' : 'Escrow Secured Ecosystem'}</span>
              {onOpenPrivacy && (
                <>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={onOpenPrivacy}
                    className="text-white hover:text-emerald-300 underline underline-offset-4 cursor-pointer transition-colors"
                  >
                    {t('privacyPolicy')}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right Pane: Authentication Form */}
      <div className="w-full lg:w-1/2 flex flex-col justify-center px-6 py-10 sm:px-12 xl:px-16 bg-white">
        <div className="max-w-md mx-auto w-full">
          {/* Top Bar with Language Switcher */}
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full overflow-hidden shrink-0 flex items-center justify-center shadow-lg border-2 border-emerald-600/50 bg-white">
                <img
                  src="/assets/aistudio/Logo_circulaire_vert_VinNeem_minimaliste__1__ac14b819.png"
                  alt="VinNeem Logo"
                  className="w-full h-full object-cover"
                />
              </div>
              <span className="font-extrabold text-3xl tracking-tight text-black">VinNeem</span>
            </div>

            <button
              onClick={() => setLang(lang === 'en' ? 'fr' : 'en')}
              className="ml-auto px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-black font-extrabold text-xs transition-colors border border-gray-200 shadow-2xs"
              title={lang === 'en' ? 'Passer en Français' : 'Switch to English'}
            >
              {lang === 'en' ? 'FR' : 'EN'}
            </button>
          </div>

          {/* Form Header */}
          <div className="mb-8">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 via-emerald-600 to-emerald-950 text-white flex items-center justify-center mb-4 shadow-lg shadow-emerald-950/40 border border-emerald-300/40">
              <Building2 className="w-6 h-6 text-white drop-shadow" />
            </div>

            <h2 className="font-display text-3xl font-extrabold text-gray-950 tracking-tight">
              {mode === 'login'
                ? (lang === 'fr' ? 'Connectez-vous à votre compte' : 'Welcome Back')
                : (lang === 'fr' ? 'Créez votre compte' : 'Create Your Account')}
            </h2>

            <p className="text-sm text-gray-600 mt-2 font-medium leading-relaxed">
              {lang === 'fr'
                ? 'Rejoignez VinNeem et commencez à explorer les meilleures opportunités immobilières.'
                : 'Join VinNeem and start exploring the best real estate opportunities.'}
            </p>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="flex p-1 bg-gray-100 rounded-2xl border border-gray-200 mb-6">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all ${
                mode === 'login'
                  ? 'bg-gradient-to-r from-emerald-500 via-emerald-700 to-emerald-950 text-white shadow-lg shadow-emerald-950/30 border border-emerald-300/30'
                  : 'text-gray-600 hover:text-emerald-900'
              }`}
            >
              {lang === 'fr' ? 'Connexion' : 'Log In'}
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all ${
                mode === 'signup'
                  ? 'bg-gradient-to-r from-emerald-500 via-emerald-700 to-emerald-950 text-white shadow-lg shadow-emerald-950/30 border border-emerald-300/30'
                  : 'text-gray-600 hover:text-emerald-900'
              }`}
            >
              {lang === 'fr' ? 'Inscription' : 'Sign Up'}
            </button>
          </div>

          {/* Error Message Alert */}
          {errorMessage && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-center gap-2.5 font-medium animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* LOGIN FORM */}
          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-identifier" className="block text-xs font-bold text-gray-800 mb-1.5">
                  {lang === 'fr' ? 'Email / Code Client / Code Agent / N° Tél' : 'Email / Resident Code / Agent Code / Phone'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                  <input
                    id="login-identifier"
                    name="identifier"
                    autoComplete="username"
                    type="text"
                    autoCapitalize="none"
                    autoCorrect="off"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder={lang === 'fr' ? 'Ex: email, TNT-623378, AGT-123456 ou N° Tél' : 'e.g. email, TNT-623378, AGT-123456, or Phone'}
                    className="w-full pl-10 pr-4 py-3 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent text-gray-900 placeholder:text-gray-400 transition-all cursor-text relative z-10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-bold text-gray-800 mb-1.5">
                  {lang === 'fr' ? 'Mot de passe' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                  <input
                    id="login-password"
                    name="password"
                    autoComplete="current-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-10 py-3 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent text-gray-900 transition-all cursor-text relative z-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 z-30 p-1 cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isLoggingIn}
                  className="w-full py-4 bg-gradient-to-r from-emerald-400 via-emerald-600 via-emerald-800 to-emerald-950 hover:from-emerald-500 hover:to-black disabled:opacity-60 text-white text-sm font-extrabold rounded-xl transition-all shadow-[0_8px_25px_rgba(4,47,34,0.5)] border border-emerald-300/40 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                >
                  <span>
                    {isLoggingIn
                      ? (lang === 'fr' ? 'Vérification...' : 'Verifying...')
                      : (lang === 'fr' ? 'Se Connecter' : 'Log In')}
                  </span>
                  <ArrowRight className="w-4 h-4 text-emerald-200" />
                </button>
              </div>
            </form>
          ) : (
            /* SIGN UP FORM */
            <form onSubmit={handleSignUpSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="signup-name" className="block text-xs font-bold text-gray-800 mb-1.5">
                  {lang === 'fr' ? 'Nom complet' : 'Full Name'}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                  <input
                    id="signup-name"
                    name="name"
                    autoComplete="name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder={lang === 'fr' ? 'Ex: Mariam Ouédraogo' : 'e.g. Alexander Cole'}
                    className="w-full pl-10 pr-4 py-3 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent text-gray-900 transition-all cursor-text relative z-10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="signup-email" className="block text-xs font-bold text-gray-800 mb-1.5">
                  {lang === 'fr' ? 'Adresse email' : 'Your email'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                  <input
                    id="signup-email"
                    name="email"
                    autoComplete="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder={lang === 'fr' ? 'votre.email@exemple.com' : 'you@example.com'}
                    className="w-full pl-10 pr-4 py-3 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent text-gray-900 transition-all cursor-text relative z-10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="signup-password" className="block text-xs font-bold text-gray-800 mb-1.5">
                  {lang === 'fr' ? 'Créer un mot de passe' : 'Create Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                  <input
                    id="signup-password"
                    name="password"
                    autoComplete="new-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-10 py-3 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent text-gray-900 transition-all cursor-text relative z-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 z-30 p-1 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="signup-confirm-password" className="block text-xs font-bold text-gray-800 mb-1.5">
                  {lang === 'fr' ? 'Confirmer le mot de passe' : 'Confirm Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-20" />
                  <input
                    id="signup-confirm-password"
                    name="confirmPassword"
                    autoComplete="new-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-10 py-3 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent text-gray-900 transition-all cursor-text relative z-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 z-30 p-1 cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-4 bg-gradient-to-r from-emerald-400 via-emerald-600 via-emerald-800 to-emerald-950 hover:from-emerald-500 hover:to-black text-white text-sm font-extrabold rounded-xl transition-all shadow-[0_8px_25px_rgba(4,47,34,0.5)] border border-emerald-300/40 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                >
                  <span>{lang === 'fr' ? 'Créer un Compte' : 'Create Account'}</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                </button>
              </div>
            </form>
          )}

          {/* Bottom Switch Note */}
          <div className="mt-6 text-center text-xs text-gray-600 font-medium">
            {mode === 'login' ? (
              <p>
                {lang === 'fr' ? 'Pas encore de compte ? ' : "Don't have an account? "}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="text-black font-extrabold hover:underline ml-1 cursor-pointer"
                >
                  {lang === 'fr' ? 'Inscrivez-vous' : 'Sign Up'}
                </button>
              </p>
            ) : (
              <p>
                {lang === 'fr' ? 'Vous avez déjà un compte ? ' : 'Already have an account? '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-black font-extrabold hover:underline ml-1 cursor-pointer"
                >
                  {lang === 'fr' ? 'Connectez-vous' : 'Log In'}
                </button>
              </p>
            )}
          </div>

          {onOpenPrivacy && (
            <div className="mt-8 pt-6 border-t border-gray-100 text-center">
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="text-xs text-gray-500 hover:text-black font-semibold underline underline-offset-4 cursor-pointer transition-colors"
              >
                {t('privacyPolicy')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
