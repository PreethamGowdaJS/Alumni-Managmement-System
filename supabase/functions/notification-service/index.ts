import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { handleCorsPreflight } from '../_shared/cors.ts';
import { AuthError, authenticateRequest } from '../_shared/auth.ts';
import { isValidUuid, jsonError, jsonSuccess } from '../_shared/response.ts';

type NotificationEventType =
  | 'alumni_verification_decision'
  | 'job_moderation_decision'
  | 'mentorship_status_update'
  | 'announcement_published'
  | 'event_registration_confirmation';

interface NotificationPayload {
  event_type?: NotificationEventType;
  recipient_user_id?: string;
  subject?: string;
  message?: string;
  metadata?: Record<string, unknown>;
}

const ADMIN_ONLY_EVENTS: ReadonlySet<NotificationEventType> = new Set([
  'alumni_verification_decision',
  'job_moderation_decision',
  'announcement_published',
]);

serve(async (req: Request): Promise<Response> => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonError('METHOD_NOT_ALLOWED', 'Only POST requests are supported.', 405);
  }

  try {
    const ctx = await authenticateRequest(req);
    const body = (await req.json().catch(() => null)) as NotificationPayload | null;

    if (!body || !body.event_type || !body.subject || !body.message) {
      return jsonError('VALIDATION_ERROR', 'event_type, subject, and message are required.', 400);
    }

    if (ADMIN_ONLY_EVENTS.has(body.event_type) && ctx.role !== 'admin') {
      return jsonError('FORBIDDEN', 'Only administrators can dispatch administrative notifications.', 403);
    }

    const targetUserId = body.recipient_user_id ?? ctx.user.id;
    if (!isValidUuid(targetUserId)) {
      return jsonError('VALIDATION_ERROR', 'Invalid recipient_user_id UUID.', 400);
    }

    if (
      body.event_type === 'event_registration_confirmation' &&
      ctx.role !== 'admin' &&
      targetUserId !== ctx.user.id
    ) {
      return jsonError('FORBIDDEN', 'Users may only trigger confirmations for their own registrations.', 403);
    }

    if (body.event_type === 'mentorship_status_update' && ctx.role !== 'admin') {
      const { data: sharedMentorship, error: mentorshipErr } = await ctx.adminClient
        .from('mentorship_requests')
        .select('id')
        .or(
          `and(student_id.eq.${ctx.user.id},alumni_id.eq.${targetUserId}),and(student_id.eq.${targetUserId},alumni_id.eq.${ctx.user.id})`,
        )
        .limit(1);

      if (mentorshipErr || !sharedMentorship || sharedMentorship.length === 0) {
        return jsonError(
          'FORBIDDEN',
          'You may only notify participants of an existing mentorship request.',
          403,
        );
      }
    }

    const { data: recipient, error: recipientError } = await ctx.adminClient
      .from('profiles')
      .select('id, full_name, email')
      .eq('id', targetUserId)
      .single();

    if (recipientError || !recipient) {
      return jsonError('NOT_FOUND', 'Recipient profile not found.', 404);
    }

    // Optional external delivery (Resend or Webhook) when configured via env secrets
    const resendKey = Deno.env.get('RESEND_API_KEY');
    const webhookUrl = Deno.env.get('NOTIFICATION_WEBHOOK_URL');
    const fromEmail = Deno.env.get('NOTIFICATION_FROM_EMAIL') ?? 'noreply@alumni.reva.edu.in';

    let deliveryChannel: 'resend' | 'webhook' | 'none' = 'none';
    let delivered = false;

    if (resendKey) {
      const emailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [recipient.email],
          subject: body.subject.trim(),
          text: body.message.trim(),
        }),
      });
      if (!emailRes.ok) {
        const errText = await emailRes.text();
        return jsonError('DELIVERY_FAILED', `Email provider rejected request: ${errText}`, 502);
      }
      deliveryChannel = 'resend';
      delivered = true;
    } else if (webhookUrl) {
      const hookRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_type: body.event_type,
          recipient_id: recipient.id,
          recipient_name: recipient.full_name,
          subject: body.subject.trim(),
          message: body.message.trim(),
          metadata: body.metadata ?? {},
          sent_at: new Date().toISOString(),
        }),
      });
      if (!hookRes.ok) {
        return jsonError('DELIVERY_FAILED', `Webhook responded with status ${hookRes.status}.`, 502);
      }
      deliveryChannel = 'webhook';
      delivered = true;
    }

    // Audit the notification dispatch without storing sensitive content or credentials
    await ctx.adminClient.from('audit_logs').insert({
      performed_by: ctx.user.id,
      action: 'NOTIFICATION_DISPATCHED',
      table_name: 'notifications',
      record_id: recipient.id,
      new_data: {
        event_type: body.event_type,
        delivery_channel: deliveryChannel,
        delivered,
      },
    });

    return jsonSuccess({
      dispatched: delivered,
      delivery_channel: deliveryChannel,
      recipient_id: recipient.id,
      event_type: body.event_type,
      note: delivered
        ? 'Notification delivered via configured provider.'
        : 'No external RESEND_API_KEY or NOTIFICATION_WEBHOOK_URL configured; event logged in audit_logs.',
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return jsonError(err.code, err.message, err.status);
    }
    console.error('notification-service unexpected error:', err);
    return jsonError('INTERNAL_ERROR', 'An unexpected server error occurred.', 500);
  }
});
