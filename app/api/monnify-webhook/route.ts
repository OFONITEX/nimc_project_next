import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signature =
      request.headers.get('monnify-signature') || request.headers.get('Monnify-Signature') || '';
    const secretKey = (process.env.MONNIFY_SECRET_KEY || '').trim();

    if (
      secretKey &&
      signature &&
      !secretKey.startsWith('7V8PZ9X9Z8Y8X8W8V8U8T8S8R8Q8P8O8')
    ) {
      const expectedSig = crypto
        .createHmac('sha512', secretKey)
        .update(rawBody)
        .digest('hex');
      if (expectedSig.toLowerCase() !== signature.trim().toLowerCase()) {
        return NextResponse.json({ status: 'error', message: 'Invalid signature' }, { status: 401 });
      }
    }

    const webhookData = rawBody ? JSON.parse(rawBody) : {};
    const eventType = webhookData?.eventType || webhookData?.eventData?.eventType;
    const eventData = webhookData?.eventData || webhookData;

    if (eventType === 'SUCCESSFUL_TRANSACTION' || eventData?.paymentStatus === 'PAID') {
      const paymentRef = String(
        eventData?.paymentReference || eventData?.transactionReference || ''
      ).trim();
      const amountPaid = parseFloat(eventData?.amountPaid || eventData?.amount || '0');
      let customerEmail = String(
        eventData?.customerDTO?.email ||
          eventData?.customer?.email ||
          eventData?.customerEmail ||
          eventData?.metaData?.customerEmail ||
          eventData?.metaData?.email ||
          ''
      )
        .replace(/[\r\n\t\f\v]/g, '')
        .trim()
        .toLowerCase();

      const supabase = getSupabaseServer();

      // Lookup email by reserved virtual account reference if omitted from webhook payload
      if (!customerEmail) {
        const accountRef =
          eventData?.product?.reference ||
          eventData?.accountReference ||
          eventData?.destinationAccountInformation?.accountReference ||
          '';
        if (accountRef) {
          const { data: accUser } = await supabase
            .from('users')
            .select('email')
            .eq('monnify_account_reference', String(accountRef).trim())
            .maybeSingle();
          if (accUser?.email) customerEmail = accUser.email.toLowerCase().trim();
        }
      }

      if (customerEmail && amountPaid > 0 && paymentRef) {
        // Idempotent guard against duplicate webhook deliveries
        const { data: existingDep } = await supabase
          .from('deposits')
          .select('id, status')
          .eq('payment_reference', paymentRef)
          .maybeSingle();

        if (!existingDep || (existingDep.status !== 'credited' && existingDep.status !== 'completed')) {
          const { error: rpcErr } = await supabase.rpc('credit_wallet', {
            p_amount: amountPaid,
            p_email: customerEmail,
            p_payment_ref: paymentRef,
            p_source: 'monnify_webhook',
          });

          if (rpcErr) {
            const { data: uRow } = await supabase
              .from('users')
              .select('id, wallet_balance')
              .ilike('email', customerEmail)
              .maybeSingle();
            if (uRow) {
              const nextBal = (parseFloat(String(uRow.wallet_balance || '0')) || 0) + amountPaid;
              await supabase.from('users').update({ wallet_balance: nextBal }).eq('id', uRow.id);
              await supabase.from('deposits').insert({
                user_id: uRow.id,
                user_email: customerEmail,
                amount: amountPaid,
                payment_channel: 'monnify',
                payment_reference: paymentRef,
                status: 'credited',
                created_at: new Date().toISOString(),
              });
            }
          }
        }
      }
    }

    return NextResponse.json({ status: 'success', message: 'Webhook processed' });
  } catch (err: any) {
    return NextResponse.json({ status: 'error', message: err?.message || 'Webhook error' });
  }
}
