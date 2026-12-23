import { db } from '../db/index.ts';
import { notificationLogs } from '../db/schema.ts';

export type NotificationEvent = 'confirmation' | 'reminder' | 'cancellation' | 'reschedule';

export interface NotificationResult {
  email: {
    status: 'sent' | 'not_configured' | 'failed';
    detail: string;
  };
  whatsapp: {
    status: 'sent' | 'not_configured' | 'failed';
    detail: string;
  };
}

interface BookingNotificationPayload {
  bookingCode: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  serviceName: string;
  staffName: string | null;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  clinicName: string;
  clinicAddress: string;
  clinicPhone: string;
  event: NotificationEvent;
  extraNote?: string;
}

function buildMessageCopy(p: BookingNotificationPayload): { subject: string; text: string } {
  const doctorLine = p.staffName ? `Clinician: ${p.staffName}` : 'Clinician: Assigned upon confirmation';
  const headers: Record<NotificationEvent, string> = {
    confirmation: `Appointment Update — ${p.clinicName} (${p.bookingCode})`,
    reminder: `Appointment Reminder — ${p.clinicName} (${p.bookingCode})`,
    cancellation: `Appointment Cancelled — ${p.clinicName} (${p.bookingCode})`,
    reschedule: `Appointment Rescheduled — ${p.clinicName} (${p.bookingCode})`,
  };

  const intros: Record<NotificationEvent, string> = {
    confirmation: `Dear ${p.customerName}, your appointment request at ${p.clinicName} has been recorded.`,
    reminder: `Dear ${p.customerName}, this is a friendly reminder for your upcoming visit at ${p.clinicName}.`,
    cancellation: `Dear ${p.customerName}, your appointment (${p.bookingCode}) at ${p.clinicName} has been cancelled.`,
    reschedule: `Dear ${p.customerName}, your appointment (${p.bookingCode}) at ${p.clinicName} has been updated to a new date and time.`,
  };

  const text = [
    intros[p.event],
    '',
    `Booking ID: ${p.bookingCode}`,
    `Service: ${p.serviceName}`,
    doctorLine,
    `Date: ${p.appointmentDate}`,
    `Time: ${p.startTime} – ${p.endTime} IST`,
    `Location: ${p.clinicAddress}`,
    `Clinic Desk: ${p.clinicPhone}`,
    p.extraNote ? `Note: ${p.extraNote}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { subject: headers[p.event], text };
}

function normalizePhoneForWhatsApp(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

async function logNotification(entry: {
  bookingCode: string;
  channel: 'email' | 'whatsapp';
  event: NotificationEvent;
  recipient: string;
  status: 'sent' | 'not_configured' | 'failed';
  detail: string;
}) {
  try {
    await db.insert(notificationLogs).values(entry);
  } catch (err) {
    console.error('Failed to persist notification log:', err);
  }
}

export async function dispatchBookingNotifications(
  payload: BookingNotificationPayload,
): Promise<NotificationResult> {
  const { subject, text } = buildMessageCopy(payload);

  // 1. Email delivery via Resend API (honest reporting when unconfigured)
  let emailResult: NotificationResult['email'];
  const resendKey = process.env['RESEND_API_KEY']?.trim();
  const emailFrom = process.env['EMAIL_FROM']?.trim();

  if (!resendKey || !emailFrom) {
    emailResult = {
      status: 'not_configured',
      detail: 'Email provider not configured. Set RESEND_API_KEY and EMAIL_FROM in environment secrets to enable automated email delivery.',
    };
  } else {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [payload.customerEmail],
          subject,
          text,
        }),
      });
      if (!response.ok) {
        const bodyText = await response.text();
        emailResult = {
          status: 'failed',
          detail: `Email provider returned HTTP ${response.status}: ${bodyText.slice(0, 160)}`,
        };
      } else {
        emailResult = { status: 'sent', detail: `Delivered to ${payload.customerEmail}` };
      }
    } catch (err) {
      emailResult = {
        status: 'failed',
        detail: err instanceof Error ? err.message : 'Email delivery error.',
      };
    }
  }

  await logNotification({
    bookingCode: payload.bookingCode,
    channel: 'email',
    event: payload.event,
    recipient: payload.customerEmail,
    status: emailResult.status,
    detail: emailResult.detail,
  });

  // 2. WhatsApp Business Cloud API (honest reporting when unconfigured)
  let whatsappResult: NotificationResult['whatsapp'];
  const waToken = process.env['WHATSAPP_ACCESS_TOKEN']?.trim();
  const waPhoneId = process.env['WHATSAPP_PHONE_NUMBER_ID']?.trim();
  const waRecipient = normalizePhoneForWhatsApp(payload.customerPhone);

  if (!waToken || !waPhoneId) {
    whatsappResult = {
      status: 'not_configured',
      detail: 'WhatsApp Business API not configured. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID to enable automated WhatsApp messages.',
    };
  } else {
    try {
      const response = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(waPhoneId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${waToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: waRecipient,
            type: 'text',
            text: { body: text },
          }),
        },
      );
      if (!response.ok) {
        const bodyText = await response.text();
        whatsappResult = {
          status: 'failed',
          detail: `WhatsApp API returned HTTP ${response.status}: ${bodyText.slice(0, 160)}`,
        };
      } else {
        whatsappResult = { status: 'sent', detail: `Delivered to +${waRecipient}` };
      }
    } catch (err) {
      whatsappResult = {
        status: 'failed',
        detail: err instanceof Error ? err.message : 'WhatsApp delivery error.',
      };
    }
  }

  await logNotification({
    bookingCode: payload.bookingCode,
    channel: 'whatsapp',
    event: payload.event,
    recipient: waRecipient,
    status: whatsappResult.status,
    detail: whatsappResult.detail,
  });

  return { email: emailResult, whatsapp: whatsappResult };
}

export function getNotificationProviderStatus() {
  return {
    emailConfigured: Boolean(process.env['RESEND_API_KEY']?.trim() && process.env['EMAIL_FROM']?.trim()),
    whatsappConfigured: Boolean(
      process.env['WHATSAPP_ACCESS_TOKEN']?.trim() &&
        process.env['WHATSAPP_PHONE_NUMBER_ID']?.trim(),
    ),
  };
}
