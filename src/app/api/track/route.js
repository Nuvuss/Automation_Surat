import { NextResponse } from 'next/server';
import {
  getSupabaseAdmin,
  isValidLetterSelection,
  sanitizeCompanyName,
  checkWriteGuard,
} from '@/lib/supabase-server';

export async function POST(request) {
  const guard = checkWriteGuard(request);
  if (!guard.allowed) {
    return NextResponse.json({ ok: false, error: guard.error }, { status: guard.status });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Payload JSON tidak valid.' }, { status: 400 });
  }

  const { letterCategory, letterType, companyName } = body || {};
  if (!isValidLetterSelection(letterCategory, letterType)) {
    return NextResponse.json(
      { ok: false, error: 'Kategori atau jenis surat tidak valid.' },
      { status: 400 }
    );
  }

  const { client, configured } = getSupabaseAdmin();
  if (!configured || !client) {
    return NextResponse.json(
      { ok: false, skipped: true, reason: 'supabase_not_configured' },
      { status: 202 }
    );
  }

  const { data, error } = await client
    .from('download_events')
    .insert({
      letter_category: letterCategory,
      letter_type: letterType,
      company_name: sanitizeCompanyName(companyName),
    })
    .select('id')
    .single();

  if (error) {
    console.error('Supabase insert error:', error.message);
    return NextResponse.json({ ok: false, error: 'Gagal menyimpan log.' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, id: data?.id }, { status: 201 });
}
