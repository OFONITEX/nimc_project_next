import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getSupabaseServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const authUser = await getAuthenticatedUser(request);
    if (!authUser || !authUser.email) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseServer();
    const { data: profile } = await supabase
      .from('users')
      .select('id, email, full_name, role, wallet_balance, agent_nin_price, agent_bvn_price, created_at')
      .eq('id', authUser.id)
      .single();

    return NextResponse.json(
      {
        success: true,
        user: profile || {
          id: authUser.id,
          email: authUser.email,
          full_name: authUser.full_name || authUser.email,
          role: authUser.role || (authUser.email.toLowerCase().trim() === 'brinoekanem@gmail.com' ? 'admin' : 'agent'),
          wallet_balance: authUser.wallet_balance || 0,
          agent_nin_price: authUser.agent_nin_price,
          agent_bvn_price: authUser.agent_bvn_price,
        },
      },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
