import React, { useState } from 'react';
import { PaymentRecord, Tenant } from '../types';
import { storageService } from '../services/storage';
import { X, Download, CheckCircle2, Check, Trash2 } from 'lucide-react';
import { useI18n } from '../services/i18n';
import jsPDF from 'jspdf';

interface ReceiptModalProps {
  payment: PaymentRecord | null;
  onClose: () => void;
}

const ENTERPRISE_LOGO_URL = '/assets/aistudio/Logo_circulaire_vert_VinNeem_minimaliste__1__ac14b819.png';

function getPaymentCoveredMonthsText(payment: PaymentRecord, tenant: Tenant | undefined, lang: string): string {
  if (!tenant) return payment.date;
  const allPayments = storageService.getPayments().filter((p) => p.tenantId === tenant.id && p.type === 'rent');
  allPayments.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  let priorMonthsCount = 0;
  for (const p of allPayments) {
    if (p.id === payment.id) break;
    if (p.isInitialEntry || (p.escrowReference && p.escrowReference.startsWith('ENTRY-'))) {
      priorMonthsCount += (p.monthsCovered || 1);
    } else {
      priorMonthsCount += (p.monthsCovered || Math.round(p.amount / (tenant.rentAmount || 1)) || 1);
    }
  }

  const isCurrentInitial = Boolean(
    payment.isInitialEntry ||
    (payment.escrowReference && payment.escrowReference.startsWith('ENTRY-'))
  );

  const monthsCovered = isCurrentInitial
    ? (payment.monthsCovered || 1)
    : (payment.monthsCovered || Math.max(1, Math.round(payment.amount / (tenant.rentAmount || 1))));

  let startYear = new Date().getFullYear();
  let startMonth = new Date().getMonth();
  if (tenant.startDate) {
    const parts = tenant.startDate.split('-');
    if (parts.length >= 2) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      if (!isNaN(y) && !isNaN(m)) {
        startYear = y;
        startMonth = m;
      }
    }
  }

  const locale = lang === 'fr' ? 'fr-FR' : 'en-US';
  const startCoveredDate = new Date(startYear, startMonth + priorMonthsCount, 1);
  const startName = startCoveredDate.toLocaleString(locale, { month: 'long', year: 'numeric' });

  if (isCurrentInitial) {
    return `${startName} (${lang === 'fr' ? '1ER MOIS D’ENTRÉE' : '1ST MOVE-IN MONTH'})`.toUpperCase();
  }

  if (monthsCovered <= 1) {
    return startName.toUpperCase();
  }
  const endCoveredDate = new Date(startYear, startMonth + priorMonthsCount + monthsCovered - 1, 1);
  const endName = endCoveredDate.toLocaleString(locale, { month: 'long', year: 'numeric' });
  return `${startName} → ${endName} (${monthsCovered} ${lang === 'fr' ? 'mois' : 'months'})`.toUpperCase();
}

async function getBase64ImageFromUrl(url: string): Promise<string> {
  const res = await fetch(url);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ payment, onClose }) => {
  const { t, lang } = useI18n();
  const [downloaded, setDownloaded] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  if (!payment) return null;

  const tenant = storageService.getTenants().find((t) => t.id === payment.tenantId);
  const agent = storageService.getAgents().find((a) => a.id === tenant?.agentId);
  const agencyName = agent?.agency || 'VinNeem Immobilier';
  const stamp = agent?.agencySettings?.receiptStamp || (agent ? `Certified by ${agent.agency} Escrow Vault` : 'Attestation Officielle VinNeem');
  const activeLogoUrl = agent?.agencySettings?.logoUrl || ENTERPRISE_LOGO_URL;

  const isInitial = Boolean(
    payment.isInitialEntry ||
    (payment.escrowReference && payment.escrowReference.startsWith('ENTRY-')) ||
    (payment.rentCaution && payment.rentCaution > 0) ||
    (payment.oneaCaution && payment.oneaCaution > 0)
  );

  const initialRent = payment.rentAmount || tenant?.rentAmount || Math.max(0, payment.amount - (payment.rentCaution || 0) - (payment.oneaCaution || 0));
  const rentCaution = payment.rentCaution || (isInitial ? tenant?.rentCaution || 0 : 0);
  const oneaCaution = payment.oneaCaution || (isInitial ? tenant?.oneaCaution || 0 : 0);

  const handleDeleteReceipt = async () => {
    const confirmMsg =
      lang === 'fr'
        ? `Supprimer définitivement cette quittance (${payment.amount.toLocaleString()} CFA - ${payment.escrowReference}) ?`
        : `Permanently delete this receipt (${payment.amount.toLocaleString()} CFA - ${payment.escrowReference})?`;
    if (window.confirm(confirmMsg)) {
      await storageService.deletePayment(payment.id);
      onClose();
    }
  };

  const handleDownloadPdf = async () => {
    setIsGenerating(true);
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a5', // Standard A5 receipt: 148mm x 210mm
      });

      // Background Page
      doc.setFillColor(255, 255, 255);
      doc.rect(0, 0, 148, 210, 'F');

      // Top Deep Emerald Header Banner
      doc.setFillColor(2, 40, 26); // #02281a
      doc.rect(0, 0, 148, 38, 'F');

      // Load & Embed Enterprise Logo in Header
      try {
        const logoBase64 = await getBase64ImageFromUrl(activeLogoUrl);
        // Circular logo container on the left
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(12, 6, 26, 26, 13, 13, 'F');
        doc.addImage(logoBase64, 'PNG', 13, 7, 24, 24);
      } catch (e) {
        console.warn('Could not load logo for header:', e);
      }

      // Header Typography (Aligned to right of logo)
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isInitial ? 12.5 : 14);
      doc.text(
        isInitial
          ? (lang === 'fr' ? "QUITTANCE D'ENTRÉE & CAUTIONS" : 'MOVE-IN & CAUTIONS RECEIPT')
          : (lang === 'fr' ? 'QUITTANCE DE LOYER' : 'RENT PAYMENT RECEIPT'),
        88,
        16,
        { align: 'center' }
      );

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(167, 243, 208); // emerald-200
      doc.text(agencyName.toUpperCase(), 88, 23, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(209, 250, 229); // emerald-100
      doc.text(
        isInitial
          ? (lang === 'fr' ? 'Règlement Initial d’Entrée & Cautions de Garantie' : 'Initial Move-in & Guarantee Deposit Settlement')
          : (lang === 'fr' ? 'Attestation Officielle de Paiement Sécurisé' : 'Official Escrow Verified Receipt'),
        88,
        29,
        { align: 'center' }
      );

      // Amount Highlight Box
      doc.setDrawColor(209, 250, 229);
      doc.setFillColor(240, 253, 244); // emerald-50
      doc.roundedRect(12, 43, 124, 25, 4, 4, 'FD');

      // Formatted Amount
      doc.setTextColor(2, 44, 34); // emerald-950
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(17);
      doc.text(`${payment.amount.toLocaleString()} CFA`, 74, 55, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(5, 150, 105); // emerald-600
      doc.text(
        isInitial
          ? (lang === 'fr' ? '1ER MOIS + CAUTIONS · VALIDÉ SÉQUESTRE' : '1ST MONTH + CAUTIONS · ESCROW VERIFIED')
          : `${payment.type.toUpperCase()} · ${payment.status.toUpperCase()} · ${payment.escrowReference}`,
        74,
        63,
        { align: 'center' }
      );

      // Key-Value Details Table
      let currentY = 75;
      const addRow = (label: string, value: string, isEmphasized: boolean = false) => {
        doc.setDrawColor(229, 231, 235);
        doc.setLineWidth(0.2);
        doc.line(14, currentY + 2, 134, currentY + 2);

        doc.setFont('helvetica', isEmphasized ? 'bold' : 'normal');
        doc.setFontSize(8);
        if (isEmphasized) {
          doc.setTextColor(6, 78, 59);
        } else {
          doc.setTextColor(75, 85, 99);
        }
        doc.text(label, 14, currentY);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        if (isEmphasized) {
          doc.setTextColor(4, 120, 87);
        } else {
          doc.setTextColor(17, 24, 39);
        }
        doc.text(value, 134, currentY, { align: 'right' });

        currentY += 7.8;
      };

      addRow(lang === 'fr' ? 'Locataire / Résident :' : 'Resident Tenant:', payment.tenantName);
      addRow(lang === 'fr' ? 'Maison / Propriété :' : 'Property Title:', payment.propertyTitle);
      if (payment.doorNumber) {
        addRow(lang === 'fr' ? 'Porte / Sous-logement :' : 'Door / Unit:', payment.doorNumber);
      }
      addRow(
        lang === 'fr' ? 'Période / Mois Réglé :' : 'Period / Month Covered:',
        getPaymentCoveredMonthsText(payment, tenant, lang)
      );

      // If initial move-in, provide the transparent breakdown of the funds
      if (isInitial) {
        addRow(
          lang === 'fr' ? '  • 1er Mois de Loyer :' : '  • 1st Month Rent:',
          `${initialRent.toLocaleString()} CFA`,
          true
        );
        if (rentCaution > 0) {
          addRow(
            lang === 'fr' ? '  • Caution Loyer (Bail) :' : '  • Rent Caution (Lease):',
            `${rentCaution.toLocaleString()} CFA`,
            true
          );
        }
        if (oneaCaution > 0) {
          addRow(
            lang === 'fr' ? '  • Caution ONEA (Eau) :' : '  • ONEA Water Caution:',
            `${oneaCaution.toLocaleString()} CFA`,
            true
          );
        }
        addRow(
          lang === 'fr' ? 'Total Règlement Initial :' : 'Total Initial Settlement:',
          `${payment.amount.toLocaleString()} CFA`,
          true
        );
      } else {
        addRow(
          lang === 'fr' ? 'Montant Loyer Réglé :' : 'Settled Rent Amount:',
          `${payment.amount.toLocaleString()} CFA`,
          true
        );
      }

      addRow(
        lang === 'fr' ? 'Date de Transaction :' : 'Transaction Date:',
        new Date(payment.date).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US')
      );
      addRow(lang === 'fr' ? 'Mode de Règlement :' : 'Payment Method:', 'Orange Money / Séquestre');
      addRow(lang === 'fr' ? 'Référence Transaction :' : 'Escrow Reference:', payment.escrowReference);
      addRow(
        lang === 'fr' ? 'Garantie & Statut :' : 'Verification Status:',
        lang === 'fr' ? 'Sécurisé & Validé en Séquestre' : 'Secured & Validated in Escrow'
      );

      // Certification Stamp Box with Logo
      currentY += 3;
      doc.setDrawColor(52, 211, 153); // emerald-400
      doc.setFillColor(236, 253, 245);
      doc.roundedRect(14, currentY, 120, 18, 3, 3, 'FD');

      // Stamp Logo
      try {
        const logoBase64 = await getBase64ImageFromUrl(ENTERPRISE_LOGO_URL);
        doc.addImage(logoBase64, 'PNG', 17, currentY + 2.5, 13, 13);
      } catch (e) {
        // ignore
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(6, 78, 59);
      doc.text(
        lang === 'fr' ? "SCEAU D'ATTESTATION & GARANTIE SÉQUESTRE" : 'ESCROW VERIFICATION & AGENCY SEAL',
        76,
        currentY + 6.5,
        { align: 'center' }
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(4, 120, 87);
      doc.text(stamp || 'Certified by VinNeem Escrow Architecture', 76, currentY + 12.5, { align: 'center' });

      // Bottom Legal Notice
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(156, 163, 175);
      doc.text(
        lang === 'fr'
          ? 'Ce document officiel fait valoir ce que de droit comme preuve légale de paiement.'
          : 'This official document serves as legal proof of payment.',
        74,
        202,
        { align: 'center' }
      );

      // Filename
      const cleanName = (payment.tenantName || 'Resident').replace(/[^a-zA-Z0-9]/g, '_');
      const filename = `Quittance_${cleanName}_${payment.escrowReference || 'Recu'}.pdf`;

      // Instant Download PDF
      doc.save(filename);

      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 3000);
    } catch (err) {
      console.error('Error generating receipt PDF:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/40 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-md max-h-[95vh] bg-white rounded-3xl shadow-2xl border border-emerald-300 flex flex-col overflow-hidden">
        
        {/* Header - Sticky with Back Button always visible */}
        <div className="sticky top-0 z-20 px-6 py-4 bg-emerald-950 text-white flex items-center justify-between border-b border-emerald-800 shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full overflow-hidden bg-white border-2 border-emerald-400 shrink-0 flex items-center justify-center shadow-xs">
              <img src={activeLogoUrl} alt="Logo Entreprise" className="w-full h-full object-cover" />
            </div>
            <div>
              <h3 className="font-bold text-sm leading-tight">
                {isInitial
                  ? (lang === 'fr' ? "Quittance d'Entrée & Cautions" : 'Move-in & Caution Receipt')
                  : t('officialReceipt')}
              </h3>
              <p className="text-[10px] text-emerald-400 uppercase font-semibold tracking-wider">
                {agencyName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-emerald-200 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-bold border border-emerald-700 shadow-xs"
            title={lang === 'fr' ? 'Fermer la quittance' : 'Close receipt'}
          >
            <X className="w-4 h-4" />
            <span>{lang === 'fr' ? 'Retour' : 'Back'}</span>
          </button>
        </div>

        {/* Receipt Slip Preview (Scrollable) */}
        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          <div className="text-center pb-4 border-b border-dashed border-emerald-200 space-y-1">
            <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto mb-2 border border-emerald-300">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h4 className="font-extrabold text-2xl text-emerald-950 font-mono">
              {payment.amount.toLocaleString()} CFA
            </h4>
            <div className="flex items-center justify-center gap-2">
              <span className={`text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                isInitial
                  ? 'bg-emerald-200 text-emerald-900 border border-emerald-300'
                  : 'bg-emerald-100 text-emerald-800'
              }`}>
                {isInitial
                  ? (lang === 'fr' ? 'ENTRÉE & CAUTIONS' : 'MOVE-IN & CAUTIONS')
                  : `${payment.type.toUpperCase()} · ${payment.status.toUpperCase()}`}
              </span>
            </div>
            <p className="text-[11px] text-emerald-800 font-mono">
              {payment.escrowReference}
            </p>
          </div>

          {/* Itemized Move-in Breakdown (if initial receipt) */}
          {isInitial && (
            <div className="p-3.5 bg-emerald-50/90 rounded-2xl border border-emerald-200 space-y-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 block">
                {lang === 'fr' ? '📦 Détail du Règlement Initial d’Entrée' : '📦 Initial Move-in Package Breakdown'}
              </span>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between py-0.5 text-emerald-950 font-semibold border-b border-emerald-100">
                  <span>{lang === 'fr' ? '• 1er Mois de Loyer :' : '• 1st Month Rent:'}</span>
                  <span className="font-bold font-mono">{initialRent.toLocaleString()} CFA</span>
                </div>
                {rentCaution > 0 && (
                  <div className="flex justify-between py-0.5 text-emerald-950 font-semibold border-b border-emerald-100">
                    <span>{lang === 'fr' ? '• Caution Loyer (Bail) :' : '• Rent Caution (Lease):'}</span>
                    <span className="font-bold font-mono text-emerald-800">{rentCaution.toLocaleString()} CFA</span>
                  </div>
                )}
                {oneaCaution > 0 && (
                  <div className="flex justify-between py-0.5 text-emerald-950 font-semibold border-b border-emerald-100">
                    <span>{lang === 'fr' ? '• Caution ONEA (Eau) :' : '• ONEA Caution (Water):'}</span>
                    <span className="font-bold font-mono text-sky-800">{oneaCaution.toLocaleString()} CFA</span>
                  </div>
                )}
                <div className="flex justify-between pt-1.5 font-black text-emerald-950">
                  <span>{lang === 'fr' ? 'Total Encaissé :' : 'Total Settled:'}</span>
                  <span className="font-mono text-emerald-900 font-extrabold">{payment.amount.toLocaleString()} CFA</span>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-emerald-100">
              <span className="text-emerald-800 font-semibold">{lang === 'fr' ? 'Locataire :' : 'Resident Tenant:'}</span>
              <span className="font-bold text-emerald-950">{payment.tenantName}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-emerald-100">
              <span className="text-emerald-800 font-semibold">{lang === 'fr' ? 'Propriété :' : 'Property:'}</span>
              <span className="font-bold text-emerald-950 max-w-[200px] truncate">{payment.propertyTitle}</span>
            </div>
            {payment.doorNumber && (
              <div className="flex justify-between py-1 border-b border-emerald-100">
                <span className="text-emerald-800 font-semibold">{lang === 'fr' ? 'Porte / Logement :' : 'Door / Unit:'}</span>
                <span className="font-bold text-emerald-900 bg-emerald-100/70 px-2 py-0.5 rounded-md font-mono">{payment.doorNumber}</span>
              </div>
            )}
            <div className="flex justify-between py-1 border-b border-emerald-100">
              <span className="text-emerald-800 font-semibold">{lang === 'fr' ? 'Mois Réglé(s) / Période :' : 'Months Covered:'}</span>
              <span className="font-bold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded-md font-mono text-[11px]">
                {getPaymentCoveredMonthsText(payment, tenant, lang)}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-emerald-100">
              <span className="text-emerald-800 font-semibold">{lang === 'fr' ? 'Date de Transaction :' : 'Transaction Date:'}</span>
              <span className="font-bold text-emerald-950">{new Date(payment.date).toLocaleDateString()}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-emerald-100">
              <span className="text-emerald-800 font-semibold">{lang === 'fr' ? 'Garantie Séquestre :' : 'Escrow Vault Status:'}</span>
              <span className="font-bold text-emerald-700">{lang === 'fr' ? 'Sécurisé & Vérifié' : 'Secured & Verified'}</span>
            </div>
          </div>

          {/* Agency Stamp with Logo */}
          <div className="p-3 bg-emerald-50/80 rounded-2xl border border-dashed border-emerald-300 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full overflow-hidden bg-white border border-emerald-300 shrink-0 flex items-center justify-center p-0.5">
              <img src={activeLogoUrl} alt="Logo" className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <span className="text-[9px] uppercase font-bold text-emerald-600 block tracking-wider">
                {lang === 'fr' ? 'Sceau d’Attestation Agence' : 'Agency Certified Verification'}
              </span>
              <p className="text-[11px] font-mono font-bold text-emerald-950 truncate">
                {stamp}
              </p>
            </div>
          </div>

          {/* Action Buttons: Download PDF & Delete Receipt */}
          <div className="pt-2 space-y-2">
            <button
              onClick={handleDownloadPdf}
              disabled={isGenerating}
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isGenerating ? (
                <span>{lang === 'fr' ? 'Génération du PDF...' : 'Generating PDF...'}</span>
              ) : downloaded ? (
                <>
                  <Check className="w-4 h-4 text-emerald-200" />
                  <span>{lang === 'fr' ? 'PDF Téléchargé avec Succès !' : 'PDF Downloaded Successfully!'}</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>{lang === 'fr' ? 'Télécharger la Quittance PDF' : 'Download PDF Receipt'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDeleteReceipt}
              className="w-full py-2.5 px-4 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Supprimer cette quittance' : 'Delete this receipt'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
