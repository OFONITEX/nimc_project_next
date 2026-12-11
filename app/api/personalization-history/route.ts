import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getSupabaseServer, getDevAdminToken } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    let authUser = await getAuthenticatedUser(request);

    // On localhost dev only, if browser sent no/stripped header, allow dev admin fallback if explicitly running in development
    if (!authUser && process.env.NODE_ENV === 'development') {
      const hasAuthHeader = !!(request.headers.get('authorization') || request.headers.get('Authorization'));
      if (!hasAuthHeader) {
        const devToken = await getDevAdminToken();
        if (devToken) {
          authUser = await getAuthenticatedUser(request, devToken);
        }
      }
    }

    if (!authUser) {
      return NextResponse.json({ success: true, rows: [] });
    }

    const supabase = getSupabaseServer();
    const normalizedEmail = (authUser.email || '').toLowerCase().trim();
    const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || authUser.role === 'admin';

    let query = supabase
      .from('verification_history')
      .select('*')
      .ilike('service_type', '%personalization%')
      .order('created_at', { ascending: false })
      .limit(50);

    if (!isAdmin) {
      if (authUser.id && normalizedEmail) {
        query = query.or(`user_id.eq.${authUser.id},user_email.eq.${normalizedEmail}`);
      } else if (authUser.id) {
        query = query.eq('user_id', authUser.id);
      } else if (normalizedEmail) {
        query = query.eq('user_email', normalizedEmail);
      }
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ success: false, rows: [], error: error.message }, { status: 200 });
    }

    const rows = (data || []).filter((r: any) => {
      if (isAdmin) return true;
      return (
        (authUser.id && r.user_id === authUser.id) ||
        (normalizedEmail && (r.user_email || '').toLowerCase().trim() === normalizedEmail)
      );
    });

    return NextResponse.json(
      { success: true, rows, syncedAt: new Date().toISOString() },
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
