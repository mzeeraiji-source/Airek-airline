import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { confirmBookingPayment, getDb, persistDb } from '@/lib/store';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      // Daraja webhook payload OR local sandbox completion call
      checkoutRequestId?: string;
      ResultCode?: number;
      Body?: {
        stkCallback?: {
          CheckoutRequestID?: string;
          ResultCode?: number;
          ResultDesc?: string;
          CallbackMetadata?: { Item?: Array<{ Name: string; Value?: string | number }> };
        };
      };
    };

    const stkCb = body.Body?.stkCallback;
    const checkoutId = stkCb?.CheckoutRequestID || body.checkoutRequestId;
    const resultCode = stkCb?.ResultCode ?? body.ResultCode ?? 0;

    if (!checkoutId) {
      return NextResponse.json(
        { success: false, data: null, error: 'Missing CheckoutRequestID', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }

    const db = getDb();
    const pendingPay = db.payments.find((p) => p.mpesaCheckoutId === checkoutId);
    if (!pendingPay) {
      return NextResponse.json(
        { success: false, data: null, error: 'Payment session not found', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    if (resultCode !== 0) {
      pendingPay.status = 'failed';
      persistDb(db);
      return NextResponse.json({
        success: false,
        data: { status: 'failed' },
        error: stkCb?.ResultDesc || 'M-Pesa payment declined or timed out.',
        code: 'PAYMENT_FAILED',
      });
    }

    const metaReceipt = stkCb?.CallbackMetadata?.Item?.find(
      (i) => i.Name === 'MpesaReceiptNumber'
    )?.Value;
    const receipt =
      (metaReceipt ? String(metaReceipt) : undefined) ||
      `UAK${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const booking = confirmBookingPayment({
      bookingId: pendingPay.bookingId,
      method: 'mpesa',
      amount: pendingPay.amount,
      currency: pendingPay.currency,
      phone: pendingPay.phone,
      mpesaCheckoutId: checkoutId,
      mpesaReceipt: receipt,
    });

    return NextResponse.json({
      success: true,
      data: { booking, receipt },
      error: null,
      code: 'TICKETED',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Callback processing error';
    return NextResponse.json(
      { success: false, data: null, error: msg, code: 'CALLBACK_ERROR' },
      { status: 500 }
    );
  }
}
