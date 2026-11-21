import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getSupabaseServer } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  try {
    const authUser = await getAuthenticatedUser(request);
    if (!authUser) {
      return NextResponse.json({ success: true, rows: [] });
    }

    const supabase = getSupabaseServer();
    const normalizedEmail = (authUser.email || '').toLowerCase().trim();
    const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || authUser.role === 'admin';

    let query = supabase
      .from('verification_history')
      .select('*')
      .eq('service_type', 'bvn_retrieval')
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
      return NextResponse.json({ success: false, rows: [] }, { status: 200 });
    }

    const rows = (data || []).filter((r: any) => {
      if (isAdmin) return true;
      return (
        (authUser.id && r.user_id === authUser.id) ||
        (normalizedEmail && (r.user_email || '').toLowerCase().trim() === normalizedEmail)
      );
    });

    return NextResponse.json({ success: true, rows });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ success: false, rows: [], error: errorMsg }, { status: 200 });
  }
}
