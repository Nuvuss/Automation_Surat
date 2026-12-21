'use client';

import React, { useState, useId, useRef, useEffect, useSyncExternalStore } from 'react';
import {
  TEMPLATES,
  OFFERING_PROGRAMS,
  LOC_PROGRAMS,
  DEFAULT_LOC_DATA,
  ROMAN_MONTHS,
  INDO_MONTHS,
  emptySubscribe,
  getClientTodayString,
  parseLetterDateMonthYear,
} from '@/config/templates';
import AppHeader from '@/components/AppHeader';
import LetterForm from '@/components/LetterForm';
import LetterPreview from '@/components/LetterPreview';
import GoogleDocsModal from '@/components/GoogleDocsModal';
import { exportBlobToGoogleDocs } from '@/lib/google-docs-exporter';
import { trackLetterExport } from '@/lib/analytics-tracker';

export default function SuratPenawaranGenerator() {
  const templateSelectId = useId();
  const roleSelectId = useId();
  const customRoleId = useId();
  const companyNameId = useId();
  const locationSelectId = useId();
  const customLocationId = useId();
  const employeeNameId = useId();
  const letterDateId = useId();
  const letterSeqId = useId();
  const startDateId = useId();
  const normalPriceId = useId();
  const promoPriceId = useId();
  const additionalNoteId = useId();
  const certOptionId = useId();

  // Letter Category: 'penawaran' or 'loc'
  const [letterCategory, setLetterCategory] = useState('penawaran');

  // Offering Template Type State
  const [templateType, setTemplateType] = useState('itb');

  // 3 Parameter Utama Penawaran
  const [roleOption, setRoleOption] = useState('Management');
  const [customRole, setCustomRole] = useState('');
  const [companyName, setCompanyName] = useState('PT Hatten Bali Tbk');
  const [locationOption, setLocationOption] = useState('di tempat');
  const [customLocation, setCustomLocation] = useState('');

  // Nama Karyawan / Peserta Penawaran
  const [employeeName, setEmployeeName] = useState('______');

  // Real-time client clock synchronization without hydration mismatch
  const clientDateString = useSyncExternalStore(
    emptySubscribe,
    getClientTodayString,
    () => 'Jakarta, 15 Oktober 2026'
  );

  const clientRomanMonth = useSyncExternalStore(
    emptySubscribe,
    () => ROMAN_MONTHS[new Date().getMonth()],
    () => 'X'
  );

  const clientYear = useSyncExternalStore(
    emptySubscribe,
    () => String(new Date().getFullYear()),
    () => '2026'
  );

  // Custom user override for date (if user edits it)
  const [customLetterDate, setCustomLetterDate] = useState('');
  const letterDate = customLetterDate !== '' ? customLetterDate : clientDateString;

  // Detail surat Penawaran
  const [letterSeq, setLetterSeq] = useState('06');
  const [startDate, setStartDate] = useState('15 December 2026');
  const [normalPrice, setNormalPrice] = useState('Rp16.000.000');
  const [promoPrice, setPromoPrice] = useState('Rp14.500.000');
  const [additionalNote, setAdditionalNote] = useState('(harga khusus early bird)');
  const [fsCertOption, setFsCertOption] = useState('Sertifikat penyelesaian program dari RevoU');

  const [signerName, setSignerName] = useState('Pita Rini Fajrian Ramadhani');
  const [signerEmail, setSignerEmail] = useState('admission@revou.co');
  const [signerTitle, setSignerTitle] = useState('Admission Lead');

  // ================= State Khusus Surat LoC =================
  const [locProgram, setLocProgram] = useState(DEFAULT_LOC_DATA.programId);
  const [locApproverName, setLocApproverName] = useState(DEFAULT_LOC_DATA.approverName);
  const [locApproverPosition, setLocApproverPosition] = useState(DEFAULT_LOC_DATA.approverPosition);
  const [locInstitutionName, setLocInstitutionName] = useState(DEFAULT_LOC_DATA.institutionName);
  const [locNpwp, setLocNpwp] = useState(DEFAULT_LOC_DATA.npwp);
  const [locAddress, setLocAddress] = useState(DEFAULT_LOC_DATA.address);
  const [locApplicantsText, setLocApplicantsText] = useState(DEFAULT_LOC_DATA.applicantsText);
  const [locTuition, setLocTuition] = useState(DEFAULT_LOC_DATA.tuitionAmount);
  const [locBatchDate, setLocBatchDate] = useState(DEFAULT_LOC_DATA.batchDate);
  const [locPlace, setLocPlace] = useState(DEFAULT_LOC_DATA.place);

  const currentLocProgram = LOC_PROGRAMS.find((p) => p.id === locProgram) || LOC_PROGRAMS[0];

  // UI state
  const [zoomScale, setZoomScale] = useState(0.88);
  const [showHighlights, setShowHighlights] = useState(true);
  const [showGdocsModal, setShowGdocsModal] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isExportingGdocs, setIsExportingGdocs] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = (message, type = 'success', actionUrl = null, actionLabel = null) => {
    setToast({ message, type, actionUrl, actionLabel });
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, actionUrl ? 8000 : 3500);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Theme state: 'light' or 'dark'
  const [theme, setTheme] = useState('light');

  React.useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('revou-theme');
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      const initialTheme = savedTheme || (prefersDark ? 'dark' : 'light');
      document.documentElement.setAttribute('data-theme', initialTheme);
      if (initialTheme !== 'light') {
        requestAnimationFrame(() => setTheme(initialTheme));
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    try {
      localStorage.setItem('revou-theme', nextTheme);
      document.documentElement.setAttribute('data-theme', nextTheme);
    } catch {
      // ignore
    }
  };

  // Switch Category Handler
  const handleCategoryChange = (newCat) => {
    setLetterCategory(newCat);
  };

  // Switch LoC Program Handler
  const handleLocProgramChange = (newProgId) => {
    setLocProgram(newProgId);
  };

  // Switch Template Handler
  const handleTemplateChange = (newType) => {
    setTemplateType(newType);
    const tmpl = TEMPLATES[newType];
    setCustomLetterDate('');
    setLetterSeq(tmpl.seqNumber);
    setCompanyName(tmpl.defaultCompany);
    setRoleOption(tmpl.defaultRole);
    setCustomRole('');
    setLocationOption(tmpl.defaultLocation);
    setCustomLocation('');
    setEmployeeName(tmpl.defaultEmployee);
    setStartDate(tmpl.startDate);
    setNormalPrice(tmpl.normalPrice);
    setPromoPrice(tmpl.promoPrice);
    setAdditionalNote(tmpl.additionalNote);
    setSignerName(tmpl.signerName);
    setSignerEmail(tmpl.signerEmail);
    setSignerTitle(tmpl.signerTitle);
    setFsCertOption('Sertifikat penyelesaian program dari RevoU');
  };

  // Compute final display strings for Penawaran
  const isFullstack = templateType === 'fsda' || templateType === 'fsdm' || templateType === 'fsse';
  const effectiveRole = roleOption === 'Custom' ? (customRole.trim() || 'Management') : roleOption;
  const effectiveCompany = companyName.trim() || '[Nama Perusahaan]';
  const effectiveLocation = locationOption === 'Custom' ? (customLocation.trim() || 'di tempat') : locationOption;
  const effectiveEmployee = employeeName.trim();
  const { romanMonth: letterRomanMonth, year: letterYear } = parseLetterDateMonthYear(
    letterDate,
    clientRomanMonth,
    clientYear
  );
  const effectiveLetterNumber = `${(letterSeq || '01').trim()}/SP/ADM/${letterRomanMonth}/${letterYear}`;
  const fullPromoPrice = additionalNote.trim()
    ? `${promoPrice.trim()} ${additionalNote.trim()}`
    : promoPrice.trim();

  const currentTemplate = TEMPLATES[templateType];
  const effectiveCertification = isFullstack ? fsCertOption : currentTemplate.certification;

  // Set today's Indonesian date
  const setTodayDate = () => {
    setCustomLetterDate(getClientTodayString());
  };

  // Reset to default
  const handleReset = () => {
    if (letterCategory === 'penawaran') {
      handleTemplateChange(templateType);
      showToast(`Form dikembalikan ke default (${currentTemplate.name}).`, 'info');
    } else {
      setLocApproverName(DEFAULT_LOC_DATA.approverName);
      setLocApproverPosition(DEFAULT_LOC_DATA.approverPosition);
      setLocInstitutionName(DEFAULT_LOC_DATA.institutionName);
      setLocNpwp(DEFAULT_LOC_DATA.npwp);
      setLocAddress(DEFAULT_LOC_DATA.address);
      setLocApplicantsText(DEFAULT_LOC_DATA.applicantsText);
      setLocTuition(DEFAULT_LOC_DATA.tuitionAmount);
      setLocBatchDate(DEFAULT_LOC_DATA.batchDate);
      setLocPlace(DEFAULT_LOC_DATA.place);
      showToast('Form LoC dikembalikan ke default.', 'info');
    }
  };

  // Shared payload for Penawaran generators
  const documentPayload = {
    templateType,
    currentTemplate,
    letterDate,
    effectiveLetterNumber,
    effectiveRole,
    effectiveCompany,
    effectiveLocation,
    effectiveEmployee,
    startDate,
    normalPrice,
    promoPrice,
    additionalNote,
    fullPromoPrice,
    effectiveCertification,
    signerName,
    signerEmail,
    signerTitle,
  };

  // Direct Google Docs Export via Google Drive API (auto-converts .docx to Google Docs)
  const handleOpenGoogleDocs = async () => {
    if (isExportingGdocs) return;
    setIsExportingGdocs(true);
    try {
      const { buildPenawaranDocx, buildLocDocx } = await import('@/lib/docx-generator');
      const built = letterCategory === 'penawaran'
        ? await buildPenawaranDocx(documentPayload)
        : await buildLocDocx({
          approverName: locApproverName,
          approverPosition: locApproverPosition,
          institutionName: locInstitutionName,
          npwp: locNpwp,
          address: locAddress,
          applicants: locApplicantsText,
          tuitionAmount: locTuition,
          programName: currentLocProgram.name,
          batchDate: locBatchDate,
          place: locPlace,
        });

      if (!built?.ok) {
        showToast(built?.error || 'Gagal menyiapkan dokumen untuk Google Docs.', 'error');
        return;
      }

      const exported = await exportBlobToGoogleDocs(built.blob, built.filename);
      if (!exported?.ok) {
        showToast(exported?.error || 'Gagal membuka dokumen di Google Docs.', 'error');
        return;
      }

      trackLetterExport({
        letterCategory,
        letterType: letterCategory === 'penawaran' ? templateType : locProgram,
        companyName: letterCategory === 'penawaran' ? companyName : locInstitutionName,
      });

      const opened = window.open(exported.url, '_blank', 'noopener,noreferrer');
      if (opened) {
        showToast(`Dokumen "${exported.name}" dibuka di Google Docs.`, 'success', exported.url, 'Buka lagi');
      } else {
        showToast(`Dokumen siap di Google Docs (popup diblokir).`, 'info', exported.url, 'Buka Google Docs');
      }
    } finally {
      setIsExportingGdocs(false);
    }
  };

  // Direct download in authentic Microsoft Word .DOCX format
  const handleDownloadDocx = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const { downloadDocx, downloadLocDocx } = await import('@/lib/docx-generator');
      const result = letterCategory === 'penawaran'
        ? await downloadDocx(documentPayload)
        : await downloadLocDocx({
          approverName: locApproverName,
          approverPosition: locApproverPosition,
          institutionName: locInstitutionName,
          npwp: locNpwp,
          address: locAddress,
          applicants: locApplicantsText,
          tuitionAmount: locTuition,
          programName: currentLocProgram.name,
          batchDate: locBatchDate,
          place: locPlace,
        });

      if (result?.ok) {
        trackLetterExport({
          letterCategory,
          letterType: letterCategory === 'penawaran' ? templateType : locProgram,
          companyName: letterCategory === 'penawaran' ? companyName : locInstitutionName,
        });
        showToast(`Berhasil mengunduh ${result.filename}`, 'success');
      } else {
        showToast(result?.error || 'Gagal mengunduh file .DOCX.', 'error');
      }
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <>
      {/* Top Application Bar */}
      <AppHeader
        theme={theme}
        toggleTheme={toggleTheme}
        handleDownloadDocx={handleDownloadDocx}
        isDownloading={isDownloading}
        handleOpenGoogleDocs={handleOpenGoogleDocs}
        isExportingGdocs={isExportingGdocs}
        letterCategory={letterCategory}
      />

      {/* Main Workspace */}
      <div className="app-container">
        {/* Left Side: Form Controls */}
        <LetterForm
          // Category
          letterCategory={letterCategory}
          handleCategoryChange={handleCategoryChange}

          // Offering props
          templateSelectId={templateSelectId}
          templateType={templateType}
          handleTemplateChange={handleTemplateChange}
          currentTemplate={currentTemplate}
          roleSelectId={roleSelectId}
          roleOption={roleOption}
          setRoleOption={setRoleOption}
          customRoleId={customRoleId}
          customRole={customRole}
          setCustomRole={setCustomRole}
          companyNameId={companyNameId}
          companyName={companyName}
          setCompanyName={setCompanyName}
          locationSelectId={locationSelectId}
          locationOption={locationOption}
          setLocationOption={setLocationOption}
          customLocationId={customLocationId}
          customLocation={customLocation}
          setCustomLocation={setCustomLocation}
          employeeNameId={employeeNameId}
          employeeName={employeeName}
          setEmployeeName={setEmployeeName}
          letterDateId={letterDateId}
          letterDate={letterDate}
          setCustomLetterDate={setCustomLetterDate}
          setTodayDate={setTodayDate}
          letterSeqId={letterSeqId}
          letterSeq={letterSeq}
          setLetterSeq={setLetterSeq}
          startDateId={startDateId}
          startDate={startDate}
          setStartDate={setStartDate}
          normalPriceId={normalPriceId}
          normalPrice={normalPrice}
          setNormalPrice={setNormalPrice}
          promoPriceId={promoPriceId}
          promoPrice={promoPrice}
          setPromoPrice={setPromoPrice}
          additionalNoteId={additionalNoteId}
          additionalNote={additionalNote}
          setAdditionalNote={setAdditionalNote}
          isFullstack={isFullstack}
          certOptionId={certOptionId}
          fsCertOption={fsCertOption}
          setFsCertOption={setFsCertOption}

          // LoC props
          locProgram={locProgram}
          handleLocProgramChange={handleLocProgramChange}
          currentLocProgram={currentLocProgram}
          locApproverName={locApproverName}
          setLocApproverName={setLocApproverName}
          locApproverPosition={locApproverPosition}
          setLocApproverPosition={setLocApproverPosition}
          locInstitutionName={locInstitutionName}
          setLocInstitutionName={setLocInstitutionName}
          locNpwp={locNpwp}
          setLocNpwp={setLocNpwp}
          locAddress={locAddress}
          setLocAddress={setLocAddress}
          locApplicantsText={locApplicantsText}
          setLocApplicantsText={setLocApplicantsText}
          locTuition={locTuition}
          setLocTuition={setLocTuition}
          locBatchDate={locBatchDate}
          setLocBatchDate={setLocBatchDate}
          locPlace={locPlace}
          setLocPlace={setLocPlace}

          // Global actions
          handleDownloadDocx={handleDownloadDocx}
          isDownloading={isDownloading}
          handleOpenGoogleDocs={handleOpenGoogleDocs}
          isExportingGdocs={isExportingGdocs}
          handleReset={handleReset}
        />

        {/* Right Side: Document Preview Area */}
        <LetterPreview
          zoomScale={zoomScale}
          setZoomScale={setZoomScale}
          showHighlights={showHighlights}
          setShowHighlights={setShowHighlights}

          // Letter Category & LoC
          letterCategory={letterCategory}
          currentLocProgram={currentLocProgram}
          locApproverName={locApproverName}
          locApproverPosition={locApproverPosition}
          locInstitutionName={locInstitutionName}
          locNpwp={locNpwp}
          locAddress={locAddress}
          locApplicantsText={locApplicantsText}
          locTuition={locTuition}
          locBatchDate={locBatchDate}
          locPlace={locPlace}

          // Offering props
          currentTemplate={currentTemplate}
          letterDate={letterDate}
          effectiveLetterNumber={effectiveLetterNumber}
          effectiveRole={effectiveRole}
          effectiveCompany={effectiveCompany}
          effectiveLocation={effectiveLocation}
          effectiveEmployee={effectiveEmployee}
          templateType={templateType}
          startDate={startDate}
          normalPrice={normalPrice}
          promoPrice={promoPrice}
          additionalNote={additionalNote}
          fullPromoPrice={fullPromoPrice}
          effectiveCertification={effectiveCertification}
          signerName={signerName}
          signerEmail={signerEmail}
          signerTitle={signerTitle}
        />
      </div>

      {/* Google Docs Instructions Modal */}
      <GoogleDocsModal
        isOpen={showGdocsModal}
        onClose={() => setShowGdocsModal(false)}
        currentTemplate={currentTemplate}
        effectiveCompany={effectiveCompany}
        handleDownloadDocx={handleDownloadDocx}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`app-toast app-toast-${toast.type} no-print`}
          role="status"
          aria-live="polite"
        >
          <span className="app-toast-dot" aria-hidden="true" />
          <span className="app-toast-message">{toast.message}</span>
          {toast.actionUrl && (
            <a
              href={toast.actionUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="app-toast-link"
            >
              {toast.actionLabel || 'Buka'}
            </a>
          )}
        </div>
      )}
    </>
  );
}
