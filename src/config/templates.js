// Letter Categories
export const LETTER_CATEGORIES = {
  PENAWARAN: 'penawaran',
  LOC: 'loc',
};

// 9 Offering Programs (Surat Penawaran)
export const OFFERING_PROGRAMS = [
  { id: 'itb', name: 'RevoU X ITB (Data-Driven & AI Decision Making)' },
  { id: 'itb_ds', name: 'RevoU X ITB (Applied Data Science with AI)' },
  { id: 'binus', name: 'RevoU X BINUS (Applied AI, Analytics & Automation)' },
  { id: 'ui_fin', name: 'RevoU X UI (AI-Enabled Strategic Finance)' },
  { id: 'its_ops', name: 'RevoU X ITS (AI for Leaders: Smart Operations)' },
  { id: 'hr', name: 'Strategic HR with AI (RevoU Executive Program)' },
  { id: 'fsda', name: 'Full Stack Data Analytics (RevoU FSDA)' },
  { id: 'fsdm', name: 'Full Stack Digital Marketing (RevoU FSDM)' },
  { id: 'fsse', name: 'Full Stack Software Engineering (RevoU FSSE)' },
];

// 10 LoC Programs (Surat LoC / Letter of Commitment)
export const LOC_PROGRAMS = [
  { id: 'fsdm', name: 'Full-Stack Digital Marketing' },
  { id: 'fsda', name: 'Full-Stack Data Analytics' },
  { id: 'fsse', name: 'Full-Stack Software Engineering' },
  { id: 'binus_ai', name: 'Applied AI, Analytics & Automation: BINUS x RevoU' },
  { id: 'binus_cyber', name: 'Applied Cybersecurity with AI: BINUS x RevoU' },
  { id: 'itb_lead', name: 'AI & Data-Driven Decision Making for Leaders: ITB x RevoU' },
  { id: 'itb_ds', name: 'Applied Data Science with AI: ITB x RevoU' },
  { id: 'ui_fin', name: 'AI-Enabled for Strategic Finance: UI x RevoU' },
  { id: 'its_ops', name: 'AI for Leaders: Smart Operations: ITS x RevoU' },
  { id: 'hr', name: 'Strategic HR with AI' },
];

export const DEFAULT_LOC_DATA = {
  approverName: '',
  approverPosition: '',
  institutionName: 'PT ABC',
  npwp: '',
  address: '',
  applicantsText: '1. Zakki\n2. Pita',
  tuitionAmount: 'IDR 25,500,000',
  programId: 'fsdm',
  batchDate: '22 February 2027',
  place: 'Jakarta',
};

// Real-time Date and Roman Month Helpers
export const ROMAN_MONTHS = [
  'I', 'II', 'III', 'IV', 'V', 'VI',
  'VII', 'VIII', 'IX', 'X', 'XI', 'XII'
];

export const INDO_MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const emptySubscribe = () => () => { };

export function getClientTodayString() {
  const d = new Date();
  const day = d.getDate();
  const monthName = INDO_MONTHS[d.getMonth()];
  const year = d.getFullYear();
  return `Jakarta, ${day} ${monthName} ${year}`;
}

const MONTH_NAME_MAP = {
  januari: 0, january: 0, jan: 0,
  februari: 1, february: 1, feb: 1,
  maret: 2, march: 2, mar: 2,
  april: 3, apr: 3,
  mei: 4, may: 4,
  juni: 5, june: 5, jun: 5,
  juli: 6, july: 6, jul: 6,
  agustus: 7, august: 7, agu: 7, ags: 7, aug: 7,
  september: 8, sep: 8, sept: 8,
  oktober: 9, october: 9, okt: 9, oct: 9,
  november: 10, nov: 10,
  desember: 11, december: 11, des: 11, dec: 11,
};

/**
 * Extracts Roman month and 4-digit year from a free-text letter date
 * (e.g., "Jakarta, 5 Januari 2027", "23 February 2027", "15/03/2027").
 */
export function parseLetterDateMonthYear(dateStr, fallbackRomanMonth, fallbackYear) {
  if (typeof dateStr !== 'string' || !dateStr.trim()) {
    return { romanMonth: fallbackRomanMonth, year: fallbackYear };
  }

  const trimmed = dateStr.trim();
  const yearMatch = trimmed.match(/\b(19\d{2}|20\d{2})\b/);
  const year = yearMatch ? yearMatch[1] : fallbackYear;

  let monthIndex = -1;
  const words = trimmed.toLowerCase().match(/[a-z]+/g) || [];
  for (const word of words) {
    if (Object.prototype.hasOwnProperty.call(MONTH_NAME_MAP, word)) {
      monthIndex = MONTH_NAME_MAP[word];
      break;
    }
  }

  if (monthIndex === -1) {
    // Fallback for numeric dates: DD/MM/YYYY, DD-MM-YYYY, or YYYY-MM-DD
    const isoMatch = trimmed.match(/\b(?:19|20)\d{2}[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b/);
    const dmyMatch = trimmed.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](?:19|20)\d{2}\b/);
    if (isoMatch) {
      monthIndex = parseInt(isoMatch[1], 10) - 1;
    } else if (dmyMatch) {
      monthIndex = parseInt(dmyMatch[2], 10) - 1;
    }
  }

  const romanMonth = monthIndex >= 0 && monthIndex < 12
    ? ROMAN_MONTHS[monthIndex]
    : fallbackRomanMonth;

  return { romanMonth, year };
}

// Template definitions for all supported RevoU programs
export const TEMPLATES = {
  itb: {
    id: 'itb',
    name: 'RevoU X ITB',
    badge: 'Aktif',
    pillClass: 'pill-itb',
    logo: '/revou-logo.png',
    logoAlt: 'Logo RevoU',
    seqNumber: '06',
    programName: 'Program Data-Driven & AI-Enabled Decision Making for Leaders (RevoU X ITB)',
    subject: 'Informasi Program Data-Driven & AI Enabled Decision Making for Leaders (RevoU X ITB)',
    defaultCompany: 'PT Hatten Bali Tbk',
    defaultRole: 'Management',
    defaultLocation: 'di tempat',
    defaultEmployee: '______',
    startDate: '15 December 2026',
    duration: '12 minggu',
    normalPrice: 'Rp16.000.000',
    promoPrice: 'Rp14.500.000',
    additionalNote: '(harga khusus early bird)',
    format: 'Hybrid (online dan 2 sesi on-campus di Institut Teknologi Bandung)',
    onlineSchedule: 'Selasa & Kamis, pukul 19.30–21.30 WIB',
    certLabel: 'Sertifikasi',
    certification: 'Institut Teknologi Bandung (ITB)',
    signerName: 'Pita Rini Fajrian Ramadhani',
    signerEmail: 'admission@revou.co',
    signerTitle: 'Admission Lead',
    hasSignatureImage: false,
  },
  binus: {
    id: 'binus',
    name: 'RevoU X BINUS',
    badge: 'Aktif',
    pillClass: 'pill-binus',
    logo: '/revou-logo.png',
    logoAlt: 'Logo RevoU',
    seqNumber: '14',
    programName: 'Program Applied AI, Analytics & Automation (RevoU X BINUS)',
    subject: 'Informasi Program Applied AI, Analytics & Automation (RevoU X BINUS)',
    defaultCompany: 'PT Pegadaian Galeri Dua Empat',
    defaultRole: 'Management',
    defaultLocation: 'di tempat',
    defaultEmployee: 'Pak Hendra Permana',
    startDate: '30 October 2026',
    duration: '12 minggu',
    normalPrice: 'Rp15.000.000',
    promoPrice: 'Rp13.500.000',
    additionalNote: '',
    format: 'Hybrid (online dan 2 sesi on-campus di Binus Kemanggisan)',
    onlineSchedule: 'Senin, Selasa & Kamis, pukul 19.30–21.30 WIB',
    certLabel: 'Sertifikasi',
    certification: 'BINUS University',
    signerName: 'Pita Rini Fajrian Ramadhani',
    signerEmail: 'admission@revou.co',
    signerTitle: 'Admission lead',
    hasSignatureImage: false,
  },
  hr: {
    id: 'hr',
    name: 'Strategic HR with AI',
    badge: 'Aktif',
    pillClass: 'pill-hr',
    logo: '/revou-logo.png',
    logoAlt: 'Logo RevoU',
    seqNumber: '24',
    programName: 'Program Strategic HR with AI (RevoU)',
    subject: 'Informasi Program Strategic HR with AI RevoU',
    defaultCompany: 'ELNI Digital Printing',
    defaultRole: 'Management',
    defaultLocation: 'di tempat',
    defaultEmployee: 'Yudithia Aprilinda',
    startDate: '2 November 2026',
    duration: '15 minggu',
    normalPrice: 'Rp 15,000,000',
    promoPrice: 'Rp 13,500,000',
    additionalNote: '(diskon khusus early bird)',
    format: 'Full online via Zoom (seluruh sesi direkam dengan akses seumur hidup)',
    onlineSchedule: 'Senin & Selasa, pukul 19.30–21.30 WIB (lecture); Jumat, pukul 19.30–21.30 WIB (Sprint Review Assignment di akhir setiap modul)',
    certLabel: 'Sertifikat',
    certification: 'Sertifikat penyelesaian program dari RevoU',
    signerName: 'Pita Rini Fajrian Ramadhani',
    signerEmail: 'admission@revou.co',
    signerTitle: 'Admission lead',
    hasSignatureImage: false,
  },
  itb_ds: {
    id: 'itb_ds',
    name: 'RevoU X ITB (Data Science)',
    badge: 'Aktif',
    pillClass: 'pill-itb-ds',
    logo: '/revou-logo.png',
    logoAlt: 'Logo RevoU',
    seqNumber: '02',
    programName: 'Program Applied Data Science with AI (RevoU X ITB)',
    subject: 'Informasi Program Applied Data Science with AI (RevoU X ITB)',
    defaultCompany: 'PT. Triputra Agro Persada Tbk',
    defaultRole: 'Research and Development Team',
    defaultLocation: 'di tempat',
    defaultEmployee: 'Nanik Ambar Suharyanti',
    startDate: '4 Desember 2026',
    duration: '13 minggu',
    normalPrice: 'Rp16.999.000',
    promoPrice: 'Rp15.999.000',
    additionalNote: '(harga early bird)',
    format: 'Hybrid (online dan 2 sesi on-campus di Institut Teknologi Bandung)',
    onlineSchedule: 'Selasa & Kamis, pukul 19.30–21.30 WIB',
    certLabel: 'Sertifikasi',
    certification: 'Institut Teknologi Bandung (ITB)',
    signerName: 'Pita Rini Fajrian Ramadhani',
    signerEmail: 'admission@revou.co',
    signerTitle: 'Admission lead',
    hasSignatureImage: false,
  },
  fsda: {
    id: 'fsda',
    name: 'Full Stack Data Analytics (FSDA)',
    badge: 'Aktif',
    pillClass: 'pill-fsda',
    logo: '/revou-logo.png',
    logoAlt: 'Logo RevoU',
    seqNumber: '24',
    programName: 'Program Full Stack Data Analytics (RevoU)',
    subject: 'Informasi Program Full Stack Data Analytics RevoU',
    defaultCompany: 'ELNI Digital Printing',
    defaultRole: 'Management',
    defaultLocation: 'di tempat',
    defaultEmployee: 'Yudithia Aprilinda',
    startDate: '[Tanggal Mulai Batch]',
    duration: '4 bulan',
    normalPrice: 'Rp 17,999,000',
    promoPrice: 'Rp 15,999,000',
    additionalNote: '(diskon khusus early bird)',
    format: 'Full online, 100% LIVE dalam Bahasa Indonesia (seluruh sesi direkam dengan akses seumur hidup)',
    onlineSchedule: 'Senin–Kamis, pukul 19.00–21.00 WIB (lecture & simulasi); Sabtu, pukul 13.00–15.30 WIB (assignment review, opsional)',
    certLabel: 'Sertifikat',
    certification: 'Sertifikat penyelesaian program dari RevoU',
    signerName: 'Pita Rini Fajrian Ramadhani',
    signerEmail: 'admission@revou.co',
    signerTitle: 'Admission lead',
    hasSignatureImage: false,
  },
  fsdm: {
    id: 'fsdm',
    name: 'Full Stack Digital Marketing (FSDM)',
    badge: 'Aktif',
    pillClass: 'pill-fsdm',
    logo: '/revou-logo.png',
    logoAlt: 'Logo RevoU',
    seqNumber: '24',
    programName: 'Program Full Stack Digital Marketing (RevoU)',
    subject: 'Informasi Program Full Stack Digital Marketing RevoU',
    defaultCompany: 'ELNI Digital Printing',
    defaultRole: 'Management',
    defaultLocation: 'di tempat',
    defaultEmployee: 'Yudithia Aprilinda',
    startDate: '[Tanggal Mulai Batch]',
    duration: '4 bulan',
    normalPrice: 'Rp 14,999,000',
    promoPrice: 'Rp 13,999,000',
    additionalNote: '(diskon khusus early bird)',
    format: 'Full online, 100% LIVE dalam Bahasa Indonesia (seluruh sesi direkam dengan akses seumur hidup)',
    onlineSchedule: 'Senin–Kamis, pukul 19.00–21.00 WIB (lecture & simulasi); Sabtu, pukul 13.00–15.30 WIB (assignment review, opsional)',
    certLabel: 'Sertifikat',
    certification: 'Sertifikat penyelesaian program dari RevoU',
    signerName: 'Pita Rini Fajrian Ramadhani',
    signerEmail: 'admission@revou.co',
    signerTitle: 'Admission lead',
    hasSignatureImage: false,
  },
  fsse: {
    id: 'fsse',
    name: 'Full Stack Software Engineering (FSSE)',
    badge: 'Aktif',
    pillClass: 'pill-fsse',
    logo: '/revou-logo.png',
    logoAlt: 'Logo RevoU',
    seqNumber: '24',
    programName: 'Program Full Stack Software Engineering (RevoU)',
    subject: 'Informasi Program Full Stack Software Engineering RevoU',
    defaultCompany: 'ELNI Digital Printing',
    defaultRole: 'Management',
    defaultLocation: 'di tempat',
    defaultEmployee: 'Yudithia Aprilinda',
    startDate: '[Tanggal Mulai Batch]',
    duration: '5 bulan (4 fase, 21 minggu)',
    normalPrice: 'Rp 19,500,000',
    promoPrice: 'Rp 15,999,000',
    additionalNote: '(diskon khusus early bird)',
    format: 'Full online, 100% LIVE dalam Bahasa Indonesia (seluruh sesi direkam dengan akses seumur hidup)',
    onlineSchedule: 'Senin–Kamis, pukul 19.00–21.00 WIB (lecture & simulasi); Sabtu, pukul 13.00–15.30 WIB (assignment review, opsional)',
    certLabel: 'Sertifikat',
    certification: 'Sertifikat penyelesaian program dari RevoU',
    deviceRequirement: 'Laptop Windows (x64, RAM 8 GB, Intel i3 gen 5 ke atas) atau Mac (macOS Mojave 10.14 ke atas)',
    signerName: 'Pita Rini Fajrian Ramadhani',
    signerEmail: 'admission@revou.co',
    signerTitle: 'Admission lead',
    hasSignatureImage: false,
  },
  ui_fin: {
    id: 'ui_fin',
    name: 'RevoU X UI',
    badge: 'Aktif',
    pillClass: 'pill-ui-fin',
    logo: '/revou-logo.png',
    logoAlt: 'Logo RevoU',
    seqNumber: '01',
    programName: 'Program AI-Enabled Strategic Finance (RevoU X UI)',
    subject: 'Informasi Program AI-Enabled Strategic Finance (RevoU X UI)',
    defaultCompany: 'PT XXXXX',
    defaultRole: 'Management',
    defaultLocation: 'di tempat',
    defaultEmployee: '______',
    startDate: '23 February 2027',
    duration: '13 minggu',
    normalPrice: 'Rp15.000.000',
    promoPrice: 'Rp13.500.000',
    additionalNote: '(harga khusus early bird)',
    format: 'Full online dan sesi graduation di kampus UI',
    onlineSchedule: 'Selasa & Kamis, pukul 19.30–21.30 WIB',
    certLabel: 'Sertifikasi',
    certification: 'AI-Enabled Strategic Finance Certificate, diterbitkan oleh Universitas Indonesia dan RevoU',
    signerName: 'Pita Rini Fajrian Ramadhani',
    signerEmail: 'admission@revou.co',
    signerTitle: 'Admission Lead',
    hasSignatureImage: false,
  },
  its_ops: {
    id: 'its_ops',
    name: 'RevoU X ITS',
    badge: 'Aktif',
    pillClass: 'pill-its',
    logo: '/revou-logo.png',
    logoAlt: 'Logo RevoU',
    seqNumber: '14',
    programName: 'Program AI for Leaders Smart Operations (RevoU x ITS)',
    subject: 'Informasi Program AI for Leaders: Smart Operations (RevoU X ITS)',
    defaultCompany: 'PT ABC',
    defaultRole: 'Management',
    defaultLocation: 'di tempat',
    defaultEmployee: '[Nama karyawan]',
    startDate: '30 Maret 2027',
    duration: '12 minggu',
    normalPrice: 'Rp13.000.000',
    promoPrice: 'Rp11.700.000',
    additionalNote: 'per peserta (kuota terbatas diskon early bird)',
    format: 'Hybrid (online dan 2 on-campus session di ITS Surabaya)',
    onlineSchedule: 'Selasa & Kamis, pukul 19.30–21.30 WIB',
    certLabel: 'Sertifikasi',
    certification: 'Institut Teknologi Sepuluh Nopember',
    signerName: 'Pita Rini Fajrian Ramadhani',
    signerEmail: 'admission@revou.co',
    signerTitle: 'Admission Lead',
    hasSignatureImage: false,
  }
};
