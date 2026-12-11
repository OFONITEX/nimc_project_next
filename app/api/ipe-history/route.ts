import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getDevAdminToken, getSupabaseServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    let authUser = await getAuthenticatedUser(request);

    if (!authUser && process.env.NODE_ENV === 'development') {
      const hasAuthHeader = !!(request.headers.get('authorization') || request.headers.get('Authorization'));
      if (!hasAuthHeader) {
        const devToken = await getDevAdminToken();
        if (devToken) {
          authUser = await getAuthenticatedUser(request, devToken);
        }
        if (!authUser) {
          const freshToken = await getDevAdminToken(true);
          if (freshToken) {
            authUser = await getAuthenticatedUser(request, freshToken);
          }
        }
      }
    }

    if (!authUser) {
      return NextResponse.json({ success: true, rows: [] });
    }

    const supabase = getSupabaseServer();
    const normalizedEmail = (authUser.email || '').toLowerCase().trim();

    // Scope strictly to the logged-in user's own IPE submissions (avoid chaining multiple .or() in PostgREST)
    let query = supabase
      .from('verification_history')
      .select('*')
      .ilike('service_type', '%ipe%')
      .order('created_at', { ascending: false })
      .limit(100);

    if (authUser.id && normalizedEmail) {
      query = query.or(`user_id.eq.${authUser.id},user_email.ilike.${normalizedEmail}`);
    } else if (authUser.id) {
      query = query.eq('user_id', authUser.id);
    } else if (normalizedEmail) {
      query = query.ilike('user_email', normalizedEmail);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ success: false, rows: [], records: [], error: error.message }, { status: 200 });
    }

    const rows = (data || []).filter((r: any) => {
      const svc = String(r.service_type || '').toLowerCase();
      if (svc.includes('modification')) return false;
      return (
        (authUser.id && r.user_id === authUser.id) ||
        (normalizedEmail && (r.user_email || '').toLowerCase().trim() === normalizedEmail)
      );
    });

    return NextResponse.json(
      { success: true, rows, records: rows, syncedAt: new Date().toISOString() },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json({ success: false, rows: [], error: err.message }, { status: 200 });
  }
}
