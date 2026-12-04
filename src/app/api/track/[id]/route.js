import { NextResponse } from 'next/server';
import { getSupabaseAdmin, checkWriteGuard } from '@/lib/supabase-server';

export async function PATCH(request, context) {
  const guard = checkWriteGuard(request);
  if (!guard.allowed) {
    return NextResponse.json({ ok: false, error: guard.error }, { status: guard.status });
  }

  const params = await context.params;
  const id = Number(params?.id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ ok: false, error: 'ID tidak valid.' }, { status: 400 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Payload JSON tidak valid.' }, { status: 400 });
  }

  if (typeof body?.isClosedWon !== 'boolean') {
    return NextResponse.json({ ok: false, error: 'isClosedWon harus boolean.' }, { status: 400 });
  }

  const { client, configured } = getSupabaseAdmin();
  if (!configured || !client) {
    return NextResponse.json({ ok: false, error: 'Supabase belum dikonfigurasi.' }, { status: 503 });
  }

  const isClosedWon = body.isClosedWon;
  const { data, error } = await client
    .from('download_events')
    .update({
      is_closed_won: isClosedWon,
      closed_won_at: isClosedWon ? new Date().toISOString() : null,
    })
    .eq('id', id)
    .select('id, is_closed_won, closed_won_at')
    .single();

  if (error) {
    console.error('Supabase update error:', error.message);
    return NextResponse.json({ ok: false, error: 'Gagal memperbarui status Closed Won.' }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    id: data.id,
    isClosedWon: data.is_closed_won,
    closedWonAt: data.closed_won_at,
  });
}
