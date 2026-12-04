'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';

export default function AppHeader({
  theme,
  toggleTheme,
  handleDownloadDocx,
  isDownloading = false,
  handleOpenGoogleDocs,
  isExportingGdocs = false,
  letterCategory = 'penawaran',
}) {
  const isOffering = letterCategory === 'penawaran';
  return (
    <header className="app-header no-print">
      <div className="brand-wrapper">
        <Image
          src="/revou-logo.png"
          alt="Logo RevoU"
          width={40}
          height={40}
          style={{ borderRadius: '50%', objectFit: 'contain', boxShadow: '0 2px 6px rgba(0,0,0,0.1)' }}
          priority
        />
        <div className="brand-title-group">
          <h1>{isOffering ? 'Generator Surat Penawaran RevoU' : 'Generator Surat LoC RevoU'}</h1>
        </div>
      </div>

      <div className="header-actions">
        <Link
          href="/dashboard"
          className="btn btn-secondary"
          title="Lihat Dashboard Tracking Surat"
          style={{ textDecoration: 'none' }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="18" y1="20" x2="18" y2="10" />
            <line x1="12" y1="20" x2="12" y2="4" />
            <line x1="6" y1="20" x2="6" y2="14" />
          </svg>
          <span>Dashboard</span>
        </Link>

        <button
          type="button"
          className="btn-theme-toggle"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          aria-label={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          aria-pressed={theme === 'dark'}
        >
          <span className="theme-toggle-icon" aria-hidden="true">
            {theme === 'dark' ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </span>
          <span>{theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}</span>
        </button>

        {handleOpenGoogleDocs && (
          <button
            type="button"
            className="btn btn-gdocs"
            onClick={handleOpenGoogleDocs}
            disabled={isExportingGdocs || isDownloading}
            title="Unggah otomatis ke Google Drive dan langsung buka di Google Docs"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <polyline points="10 9 9 9 8 9" />
            </svg>
            <span>{isExportingGdocs ? 'Mengunggah...' : 'Buka Google Docs'}</span>
          </button>
        )}

        <button
          type="button"
          className="btn btn-primary"
          onClick={handleDownloadDocx}
          disabled={isDownloading || isExportingGdocs}
          title="Unduh file dokumen dalam format Microsoft Word (.docx)"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>{isDownloading ? 'Memproses...' : 'Unduh .DOCX'}</span>
        </button>
      </div>
    </header>
  );
}
