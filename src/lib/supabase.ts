import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { db } from '../db/index.ts';
import { notificationLogs } from '../db/schema.ts';

export interface SupabaseSyncResult {
  status: 'synced' | 'not_configured' | 'failed';
  detail: string;
}

export interface SupabaseAppointmentPayload {
  bookingCode: string;
  serviceName: string;
  staffName: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  priceInr: number | null;
  status: string;
  notes: string;
  cancellationReason?: string;
  rescheduledFrom?: string;
}

function resolveSupabaseCredentials(): {
  url: string | null;
  apiKey: string | null;
  keyMode: 'service_role' | 'publishable' | 'none';
} {
  const explicitUrl = process.env['SUPABASE_URL']?.trim();
  const projectId = process.env['SUPABASE_PROJECT_ID']?.trim();
  const url = explicitUrl || (projectId ? `https://${projectId}.supabase.co` : null);

  const serviceRoleKey = process.env['SUPABASE_SERVICE_ROLE_KEY']?.trim();
  const publishableKey =
    process.env['SUPABASE_PUBLISHABLE_KEY']?.trim() ||
    process.env['SUPABASE_ANON_KEY']?.trim();

  if (url && serviceRoleKey) {
    return { url, apiKey: serviceRoleKey, keyMode: 'service_role' };
  }
  if (url && publishableKey) {
    return { url, apiKey: publishableKey, keyMode: 'publishable' };
  }
  return { url, apiKey: null, keyMode: 'none' };
}

function getSupabaseClient(): {
  client: SupabaseClient | null;
  keyMode: 'service_role' | 'publishable' | 'none';
  url: string | null;
} {
  const { url, apiKey, keyMode } = resolveSupabaseCredentials();
  if (!url || !apiKey) {
    return { client: null, keyMode: 'none', url };
  }

  const client = createClient(url, apiKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return { client, keyMode, url };
}

export function getSupabaseConfigStatus() {
  const { url, keyMode } = resolveSupabaseCredentials();
  return {
    supabaseConfigured: keyMode !== 'none',
    supabaseKeyMode: keyMode,
    supabaseProjectHost: url ? new URL(url).hostname : null,
  };
}

async function logSupabaseEvent(entry: {
  bookingCode: string;
  event: string;
  recipient: string;
  status: 'sent' | 'not_configured' | 'failed';
  detail: string;
}) {
  try {
    await db.insert(notificationLogs).values({
      bookingCode: entry.bookingCode,
      channel: 'supabase',
      event: entry.event,
      recipient: entry.recipient,
      status: entry.status,
      detail: entry.detail,
    });
  } catch (err) {
    console.error('Failed to persist Supabase sync audit log:', err);
  }
}

export async function syncAppointmentInsertToSupabase(
  payload: SupabaseAppointmentPayload,
): Promise<SupabaseSyncResult> {
  const { client, url } = getSupabaseClient();
  if (!client || !url) {
    const result: SupabaseSyncResult = {
      status: 'not_configured',
      detail:
        'Supabase credentials not configured. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (or SUPABASE_SERVICE_ROLE_KEY) in Settings -> Secrets.',
    };
    await logSupabaseEvent({
      bookingCode: payload.bookingCode,
      event: 'insert',
      recipient: 'supabase:appointments',
      status: 'not_configured',
      detail: result.detail,
    });
    return result;
  }

  try {
    const { error } = await client.from('appointments').insert({
      booking_code: payload.bookingCode,
      service_name: payload.serviceName,
      staff_name: payload.staffName,
      customer_name: payload.customerName,
      customer_phone: payload.customerPhone,
      customer_email: payload.customerEmail,
      appointment_date: payload.appointmentDate,
      start_time: payload.startTime,
      end_time: payload.endTime,
      duration_minutes: payload.durationMinutes,
      price_inr: payload.priceInr,
      status: payload.status,
      notes: payload.notes || '',
      cancellation_reason: payload.cancellationReason || '',
      rescheduled_from: payload.rescheduledFrom || '',
    });

    if (error) {
      const msg = error.message || 'Unknown Supabase insert error';
      console.error('Supabase appointment insert failed:', error);
      await logSupabaseEvent({
        bookingCode: payload.bookingCode,
        event: 'insert',
        recipient: 'supabase:appointments',
        status: 'failed',
        detail: msg.slice(0, 240),
      });
      return { status: 'failed', detail: msg };
    }

    const okDetail = `Saved to Supabase (${new URL(url).hostname})`;
    await logSupabaseEvent({
      bookingCode: payload.bookingCode,
      event: 'insert',
      recipient: 'supabase:appointments',
      status: 'sent',
      detail: okDetail,
    });
    return { status: 'synced', detail: okDetail };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Network error syncing to Supabase.';
    console.error('Supabase sync error:', err);
    await logSupabaseEvent({
      bookingCode: payload.bookingCode,
      event: 'insert',
      recipient: 'supabase:appointments',
      status: 'failed',
      detail: detail.slice(0, 240),
    });
    return { status: 'failed', detail };
  }
}

export async function syncAppointmentUpdateToSupabase(
  bookingCode: string,
  patch: {
    status?: string;
    appointmentDate?: string;
    startTime?: string;
    endTime?: string;
    staffName?: string | null;
    notes?: string;
    cancellationReason?: string;
    rescheduledFrom?: string;
  },
): Promise<SupabaseSyncResult> {
  const { client, keyMode, url } = getSupabaseClient();
  if (!client || !url) {
    return {
      status: 'not_configured',
      detail: 'Supabase credentials not configured.',
    };
  }

  // With strict RLS (no public UPDATE policy), updates require SUPABASE_SERVICE_ROLE_KEY.
  if (keyMode !== 'service_role') {
    const detail =
      'Update skipped: add SUPABASE_SERVICE_ROLE_KEY in Settings -> Secrets to sync status updates/cancellations/reschedules securely.';
    await logSupabaseEvent({
      bookingCode,
      event: 'update',
      recipient: 'supabase:appointments',
      status: 'not_configured',
      detail,
    });
    return { status: 'not_configured', detail };
  }

  const updateBody: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.status !== undefined) updateBody['status'] = patch.status;
  if (patch.appointmentDate !== undefined) updateBody['appointment_date'] = patch.appointmentDate;
  if (patch.startTime !== undefined) updateBody['start_time'] = patch.startTime;
  if (patch.endTime !== undefined) updateBody['end_time'] = patch.endTime;
  if (patch.staffName !== undefined) updateBody['staff_name'] = patch.staffName;
  if (patch.notes !== undefined) updateBody['notes'] = patch.notes;
  if (patch.cancellationReason !== undefined) updateBody['cancellation_reason'] = patch.cancellationReason;
  if (patch.rescheduledFrom !== undefined) updateBody['rescheduled_from'] = patch.rescheduledFrom;

  try {
    const { error } = await client
      .from('appointments')
      .update(updateBody)
      .eq('booking_code', bookingCode);

    if (error) {
      console.error('Supabase appointment update failed:', error);
      await logSupabaseEvent({
        bookingCode,
        event: 'update',
        recipient: 'supabase:appointments',
        status: 'failed',
        detail: error.message.slice(0, 240),
      });
      return { status: 'failed', detail: error.message };
    }

    const okDetail = `Updated in Supabase (${new URL(url).hostname})`;
    await logSupabaseEvent({
      bookingCode,
      event: 'update',
      recipient: 'supabase:appointments',
      status: 'sent',
      detail: okDetail,
    });
    return { status: 'synced', detail: okDetail };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Network error updating Supabase.';
    await logSupabaseEvent({
      bookingCode,
      event: 'update',
      recipient: 'supabase:appointments',
      status: 'failed',
      detail: detail.slice(0, 240),
    });
    return { status: 'failed', detail };
  }
}

export async function testSupabaseConnection(): Promise<{
  ok: boolean;
  configured: boolean;
  keyMode: string;
  detail: string;
}> {
  const { client, keyMode, url } = getSupabaseClient();
  if (!client || !url) {
    return {
      ok: false,
      configured: false,
      keyMode: 'none',
      detail: 'SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are not set in environment secrets.',
    };
  }

  try {
    const { error } = await client
      .from('appointments')
      .select('booking_code', { count: 'exact', head: true });

    // For publishable keys with INSERT-only RLS, a permission error confirms the table exists & RLS protects reads!
    if (!error) {
      return {
        ok: true,
        configured: true,
        keyMode,
        detail: `Connected to ${new URL(url).hostname}; public.appointments table is reachable.`,
      };
    }

    if (error.code === '42501') {
      return {
        ok: true,
        configured: true,
        keyMode,
        detail: `Connected to ${new URL(url).hostname}; table exists and Row Level Security is active.`,
      };
    }

    return {
      ok: false,
      configured: true,
      keyMode,
      detail: `Supabase responded with: ${error.message}`,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      keyMode,
      detail: err instanceof Error ? err.message : 'Unable to reach Supabase.',
    };
  }
}
