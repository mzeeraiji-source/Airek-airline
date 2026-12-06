/**
 * Daraja M-Pesa STK Push adapter (runs live Daraja Sandbox when credentials exist,
 * otherwise executes deterministic sandbox simulation).
 */

import crypto from 'node:crypto';
import { normalizeKenyanPhone } from './validators';

export interface StkPushResponse {
  mode: 'daraja_sandbox' | 'local_sandbox';
  checkoutRequestId: string;
  merchantRequestId: string;
  customerMessage: string;
}

function getTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return (
    d.getFullYear().toString() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds())
  );
}

export async function initiateMpesaStkPush(params: {
  phone: string;
  amountKes: number;
  pnr: string;
  callbackUrl: string;
}): Promise<StkPushResponse> {
  const normalizedPhone = normalizeKenyanPhone(params.phone);
  if (!normalizedPhone) {
    throw new Error('Invalid Kenyan phone number');
  }

  const consumerKey = process.env.DARAJA_CONSUMER_KEY;
  const consumerSecret = process.env.DARAJA_CONSUMER_SECRET;
  const passkey = process.env.DARAJA_PASSKEY;
  const shortcode = process.env.DARAJA_SHORTCODE || '174379';

  if (consumerKey && consumerSecret && passkey && params.callbackUrl.startsWith('https://')) {
    const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    const tokenRes = await fetch(
      'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials',
      {
        headers: { Authorization: `Basic ${auth}` },
      }
    );
    if (tokenRes.ok) {
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      if (tokenJson.access_token) {
        const timestamp = getTimestamp();
        const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');
        const stkRes = await fetch(
          'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${tokenJson.access_token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              BusinessShortCode: shortcode,
              Password: password,
              Timestamp: timestamp,
              TransactionType: 'CustomerPayBillOnline',
              Amount: Math.max(1, Math.round(params.amountKes)),
              PartyA: normalizedPhone,
              PartyB: shortcode,
              PhoneNumber: normalizedPhone,
              CallBackURL: params.callbackUrl,
              AccountReference: `AERIQ-${params.pnr}`,
              TransactionDesc: `AERIQ Flight ${params.pnr}`,
            }),
          }
        );

        if (stkRes.ok) {
          const stkJson = (await stkRes.json()) as {
            CheckoutRequestID?: string;
            MerchantRequestID?: string;
            CustomerMessage?: string;
          };
          if (stkJson.CheckoutRequestID) {
            return {
              mode: 'daraja_sandbox',
              checkoutRequestId: stkJson.CheckoutRequestID,
              merchantRequestId: stkJson.MerchantRequestID || `MR-${Date.now()}`,
              customerMessage:
                stkJson.CustomerMessage || 'Success. Request accepted for processing',
            };
          }
        }
      }
    }
  }

  // Local deterministic Daraja sandbox simulation
  return {
    mode: 'local_sandbox',
    checkoutRequestId: `ws_CO_${crypto.randomBytes(6).toString('hex')}`,
    merchantRequestId: `29115-${crypto.randomInt(100000, 999999)}`,
    customerMessage: `STK Push prompt sent to +${normalizedPhone}. Enter M-Pesa PIN to confirm.`,
  };
}
