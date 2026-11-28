export type Language = 'en' | 'fr';

const translations: Record<Language, Record<string, string>> = {
  en: {
    appName: 'VinNeem',
    appSubtitle: 'Property Management & Commerce',
    home: 'Home',
    properties: 'Properties',
    admin: 'Admin Control',
    agent: 'Agent Workspace',
    tenant: 'Resident Portal',
    signIn: 'Log In',
    signUp: 'Sign Up',
    signOut: 'Sign Out',
    backToHome: 'Back to Home',
    signInBtn: 'Sign In to Account',
    signUpBtn: 'Create Account',
    emailLabel: 'Email Address',
    passwordLabel: 'Password',
    fullNameLabel: 'Full Name',
    confirmPasswordLabel: 'Confirm Password',
    accessCodeLabel: 'Agent Access Code',
    tempPasswordLabel: 'Password',
    assignedCapLabel: 'Assigned Listing Cap',

    frameworkTitle: 'Hierarchical Governance Framework',
    frameworkSubtitle: 'Strict Escrow & Access Control Architecture',
    frameworkDesc: 'VinNeem enforces multi-tier security where master administrators provision verified agencies, who in turn provision resident tenants with cryptographic codes and credentials.',

    level01: 'Tier 01 · Master Level',
    level1Title: 'Master Administrator Control',
    level1Desc: 'Provisions verified broker agencies, sets active listing limits, oversees platform compliance, and monitors secure escrow vaults.',
    adminGatewayBtn: 'Enter Master Control Room',

    level02: 'Tier 02 · Agency Level',
    level2Title: 'Verified Agent Portal',
    level2Desc: 'Agencies manage property portfolios, provision resident tenants, generate unique access codes, and track monthly rent ledgers.',
    agentPortalBtn: 'Access Agent Workspace',

    level03: 'Tier 03 · Resident Level',
    level3Title: 'Resident Tenant Portal',
    level3Desc: 'Verified tenants view active leases, securely execute rent escrow transfers, log maintenance tickets, and interact with commerce suites.',
    tenantPortalBtn: 'Access Resident Portal',

    featuredProperties: 'Featured Verified Residences',
    featuredPropertiesSubtitle: 'Curated residences actively managed by verified VinNeem agents.',
    contactAdminBtn: 'Contact VinNeem Admin',
    directoryTitle: 'VinNeem Property Directory',

    adminTitle: 'VinNeem Administrator Control Room',
    promoManagerSubtitle: 'Manage promotional banners cycling at the top of the VinNeem landing experience.',
    heldInEscrowNote: 'Held in VinNeem Escrow Custody',
    adminGatewayDesc: 'Restricted to authorized VinNeem systems administrators.',
    contactAdminTitle: 'Contact VinNeem Administration',
    strictlyRegulatesNote: 'VinNeem strictly regulates platform access. Agents and prospective residents must be verified prior to receiving security access codes.',
    inquirySuccess: 'Request transmitted to VinNeem Administration successfully.',
    inquirySuccessDetail: 'Your onboarding dossier has been delivered to the VinNeem Administrator. Once verified, your unique Access Code & quota will be delivered via email.',
    codeAuthTitle: 'VinNeem Secure Code Authentication',
    agentPortalModalTitle: 'VinNeem Agent Portal',
    tenantPortalModalTitle: 'VinNeem Resident Tenant Portal',
    adminGovernedNote: 'Admin-Governed Access: Agents cannot self-register. You must enter the unique Agent Access Code and password provisioned by VinNeem Admin.',
    officialReceipt: 'Official VinNeem Escrow Receipt',
    verifiedBrokerPartner: 'VinNeem Verified Broker Partner',
    escrowReceiptTitle: 'VINNEEM ESCROW SYSTEM',
    promo1Sub: 'Elevated urban living with private sky terrace & 24/7 concierge managed by VinNeem brokers.',
    promo3Cta: 'Contact VinNeem Admin',
    footerRights: '© 2026 VinNeem Systems. Escrow Protected.',
    privacyPolicy: 'Privacy Policy',
  },
  fr: {
    appName: 'VinNeem',
    appSubtitle: 'Gestion Immobilière & Commerce',
    home: 'Accueil',
    properties: 'Propriétés',
    admin: 'Contrôle Admin',
    agent: 'Espace Agent',
    tenant: 'Portail Résident',
    signIn: 'Connexion',
    signUp: 'Inscription',
    signOut: 'Déconnexion',
    backToHome: "Retour à l'Accueil",
    signInBtn: 'Se Connecter au Compte',
    signUpBtn: 'Créer un Compte',
    emailLabel: 'Adresse Email',
    passwordLabel: 'Mot de Passe',
    fullNameLabel: 'Nom Complet',
    confirmPasswordLabel: 'Confirmer le Mot de Passe',
    accessCodeLabel: "Code d'Accès Agent",
    tempPasswordLabel: 'Mot de Passe',
    assignedCapLabel: 'Plafond d’Annonces Attribué',

    frameworkTitle: 'Cadre de Gouvernance Hiérarchique',
    frameworkSubtitle: 'Architecture Stricte de Séquestre & Contrôle d’Accès',
    frameworkDesc: 'VinNeem applique une sécurité multicouche où les administrateurs principaux provisionnent des agences vérifiées, qui à leur tour provisionnent les locataires résidents avec des codes cryptographiques.',

    level01: 'Niveau 01 · Niveau Maître',
    level1Title: 'Contrôle Administrateur Principal',
    level1Desc: 'Provisionne les agences de courtage vérifiées, définit les limites d’annonces, supervise la conformité et surveille les coffres-forts de séquestre.',
    adminGatewayBtn: 'Entrer dans le Poste Maître',

    level02: 'Niveau 02 · Niveau Agence',
    level2Title: 'Portail Agent Vérifié',
    level2Desc: 'Les agences gèrent les portefeuilles immobiliers, provisionnent les locataires résidents, génèrent des codes d’accès uniques et suivent les loyers.',
    agentPortalBtn: 'Accéder à l’Espace Agent',

    level03: 'Niveau 03 · Niveau Résident',
    level3Title: 'Portail Résident Locataire',
    level3Desc: 'Les locataires vérifiés consultent les baux actifs, exécutent des transferts de séquestre sécurisés, consignent des tickets et interagissent.',
    tenantPortalBtn: 'Accéder au Portail Résident',

    featuredProperties: 'Résidences Vérifiées en Vedette',
    featuredPropertiesSubtitle: 'Propriétés d’exception gérées activement par les agents vérifiés VinNeem.',
    contactAdminBtn: 'Contacter l’Admin VinNeem',
    directoryTitle: 'Répertoire des Propriétés VinNeem',

    adminTitle: 'Poste de Contrôle Administrateur VinNeem',
    promoManagerSubtitle: 'Gérez les bannières promotionnelles défilant en haut de l’accueil VinNeem.',
    heldInEscrowNote: 'Déposé en Séquestre VinNeem',
    adminGatewayDesc: 'Accès réservé aux administrateurs de la plateforme VinNeem.',
    contactAdminTitle: 'Contacter l’Administration VinNeem',
    strictlyRegulatesNote: 'VinNeem régule strictement les accès. Les agents et résidents doivent être vérifiés avant toute délivrance de codes de sécurité.',
    inquirySuccess: 'Demande transmise avec succès à l’Administration VinNeem.',
    inquirySuccessDetail: 'Votre dossier d’intégration a été transmis à l’Administrateur VinNeem. Après vérification, votre Code d’Accès et votre quota vous parviendront par email.',
    codeAuthTitle: 'Authentification par Code Sécurisé VinNeem',
    agentPortalModalTitle: 'Portail Agent VinNeem',
    tenantPortalModalTitle: 'Portail Résident Locataire VinNeem',
    adminGovernedNote: 'Accès Régulé par l’Admin : Les agents ne peuvent pas s’auto-inscrire. Vous devez saisir le Code Agent et le mot de passe délivrés par l’Admin VinNeem.',
    officialReceipt: 'Reçu Officiel de Séquestre VinNeem',
    verifiedBrokerPartner: 'Partenaire Courtier Vérifié VinNeem',
    escrowReceiptTitle: 'SYSTÈME DE SÉQUESTRE VINNEEM',
    promo1Sub: 'Luxe urbain d’exception avec terrasse panoramique et conciergerie 24/7 géré par VinNeem.',
    promo3Cta: 'Contacter l’Admin VinNeem',
    footerRights: '© 2026 Systèmes VinNeem. Sécurisé en Séquestre.',
    privacyPolicy: 'Politique de Confidentialité',
  }
};

let currentLang: Language = (typeof localStorage !== 'undefined' && ((localStorage.getItem('vinneem_lang') || localStorage.getItem('vineem_lang')) as Language)) || 'fr';
const listeners: Set<(lang: Language) => void> = new Set();

export const i18nService = {
  getLang(): Language {
    return currentLang;
  },
  setLang(lang: Language): void {
    currentLang = lang;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('vinneem_lang', lang);
    }
    listeners.forEach((l) => {
      try {
        l(lang);
      } catch (e) {
        console.error(e);
      }
    });
  },
  subscribe(listener: (lang: Language) => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  t(key: string): string {
    return translations[currentLang][key] || translations['en'][key] || key;
  }
};

export function useI18n() {
  const [lang, setLangState] = ReactStateWrapper();
  // We can hook up to i18nService listeners in React component via useEffect or custom hook
  return {
    lang,
    setLang: (l: Language) => i18nService.setLang(l),
    t: (key: string) => i18nService.t(key)
  };
}

import { useState, useEffect } from 'react';
function ReactStateWrapper() {
  const [lang, setLang] = useState<Language>(i18nService.getLang());
  useEffect(() => {
    return i18nService.subscribe((newLang) => {
      setLang(newLang);
    });
  }, []);
  return [lang, setLang] as const;
}
