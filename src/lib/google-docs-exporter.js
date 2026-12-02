/**
 * Exports a generated .docx Blob directly to Google Docs via Google Identity Services (GIS)
 * and Google Drive API v3 (multipart upload with automatic conversion to Google Docs format).
 *
 * Requires NEXT_PUBLIC_GOOGLE_CLIENT_ID in .env.local
 */

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_UPLOAD_URL =
  'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';

let gisLoadPromise = null;
let cachedToken = null;
let cachedTokenExpiry = 0;

function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Docs export hanya tersedia di browser.'));
  }

  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Gagal memuat Google Identity Services.')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Gagal memuat script Google Identity Services. Periksa koneksi internet Anda.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

function requestDriveAccessToken(clientId) {
  const now = Date.now();
  if (cachedToken && now < cachedTokenExpiry - 60_000) {
    return Promise.resolve(cachedToken);
  }

  return new Promise((resolve, reject) => {
    if (!window.google?.accounts?.oauth2) {
      reject(new Error('Google OAuth client belum siap.'));
      return;
    }

    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (response) => {
        if (response?.error) {
          reject(new Error(response.error_description || `Login Google gagal (${response.error}).`));
          return;
        }
        if (!response?.access_token) {
          reject(new Error('Token akses Google tidak diterima.'));
          return;
        }
        cachedToken = response.access_token;
        const expiresInSec = Number(response.expires_in) || 3500;
        cachedTokenExpiry = Date.now() + expiresInSec * 1000;
        resolve(cachedToken);
      },
      error_callback: (err) => {
        if (err?.type === 'popup_closed') {
          reject(new Error('Login Google dibatalkan.'));
        } else if (err?.type === 'popup_failed_to_open') {
          reject(new Error('Popup login Google diblokir browser. Izinkan popup lalu coba lagi.'));
        } else {
          reject(new Error('Gagal membuka jendela login Google.'));
        }
      },
    });

    tokenClient.requestAccessToken({ prompt: cachedToken ? '' : 'consent' });
  });
}

async function uploadDocxAsGoogleDoc(accessToken, blob, filename) {
  const docTitle = filename.replace(/\.docx$/i, '');
  const metadata = {
    name: docTitle,
    mimeType: GOOGLE_DOC_MIME,
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json; charset=UTF-8' })
  );
  form.append('file', blob, filename);

  const response = await fetch(DRIVE_UPLOAD_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: form,
  });

  if (response.status === 401) {
    // Token expired or revoked — clear cache so next attempt re-authenticates
    cachedToken = null;
    cachedTokenExpiry = 0;
    throw new Error('Sesi Google berakhir. Silakan klik "Buka Google Docs" sekali lagi.');
  }

  if (!response.ok) {
    let detail = '';
    try {
      const errJson = await response.json();
      detail = errJson?.error?.message || '';
    } catch {
      // ignore parse errors
    }
    throw new Error(detail ? `Google Drive API error: ${detail}` : `Gagal mengunggah ke Google Drive (HTTP ${response.status}).`);
  }

  const data = await response.json();
  const url = data.webViewLink || `https://docs.google.com/document/d/${data.id}/edit`;
  return {
    fileId: data.id,
    name: data.name || docTitle,
    url,
  };
}

/**
 * Full flow: ensures Google OAuth token, uploads .docx Blob as Google Docs, and returns the live edit URL.
 */
export async function exportBlobToGoogleDocs(blob, filename) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    return {
      ok: false,
      needsConfig: true,
      error: 'NEXT_PUBLIC_GOOGLE_CLIENT_ID belum diisi di file .env.local.',
    };
  }

  try {
    await loadGoogleIdentityScript();
    const accessToken = await requestDriveAccessToken(clientId);
    const docxBlob = blob.type === DOCX_MIME ? blob : new Blob([blob], { type: DOCX_MIME });
    const uploaded = await uploadDocxAsGoogleDoc(accessToken, docxBlob, filename);
    return { ok: true, ...uploaded };
  } catch (err) {
    console.error('Google Docs export error:', err);
    return {
      ok: false,
      error: err?.message || 'Gagal membuka dokumen di Google Docs.',
    };
  }
}
