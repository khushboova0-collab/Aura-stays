import crypto from 'node:crypto';
import { formatDisplayDate } from '@aura-stays/shared';

export type FeedbackChannel = 'email' | 'sms' | 'whatsapp';
export type FeedbackChannelPreference = FeedbackChannel | 'all';

export interface SimulatedFeedbackDispatch {
  messageId: string;
  channel: FeedbackChannel;
  recipient: string;
  recipientName: string;
  bookingId: string;
  confirmationCode: string;
  stayName: string;
  subject?: string;
  messageBody: string;
  feedbackUrl: string;
  actionUrl: string;
  status: 'Simulated (Sent)';
  sentAt: string;
}

export interface SendFeedbackInvitesParams {
  preference: FeedbackChannelPreference;
  recipientEmail: string;
  recipientPhone?: string | null;
  recipientName: string;
  booking: {
    id: string;
    confirmationCode: string;
    stayName: string;
    roomName: string;
    checkIn: string;
    checkOut: string;
  };
  appBaseUrl?: string;
}

export function normalizePhoneNumber(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/[^\d+]/g, '');
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (digitsOnly.length < 7 || digitsOnly.length > 15) return null;
  return cleaned.startsWith('+') ? cleaned : `+${digitsOnly}`;
}

export function sendPostCheckoutFeedbackInvites(
  params: SendFeedbackInvitesParams
): SimulatedFeedbackDispatch[] {
  const {
    preference,
    recipientEmail,
    recipientPhone,
    recipientName,
    booking,
    appBaseUrl = '',
  } = params;

  const normalizedPhone = normalizePhoneNumber(recipientPhone);
  const channelsToSend: FeedbackChannel[] = [];

  if (preference === 'all') {
    channelsToSend.push('email');
    if (normalizedPhone) {
      channelsToSend.push('sms', 'whatsapp');
    }
  } else if (preference === 'sms' || preference === 'whatsapp') {
    if (normalizedPhone) {
      channelsToSend.push(preference);
    }
    // Always ensure email delivery as reliable backup if phone is missing
    if (!normalizedPhone) {
      channelsToSend.push('email');
    }
  } else {
    channelsToSend.push('email');
  }

  const base = appBaseUrl.replace(/\/+$/, '');
  const feedbackQuery = `?feedback=${encodeURIComponent(booking.id)}&code=${encodeURIComponent(booking.confirmationCode)}`;
  const feedbackUrl = base ? `${base}/${feedbackQuery}` : `/${feedbackQuery}`;
  const firstName = (recipientName || 'Guest').trim().split(/\s+/)[0] || 'Guest';
  const sentAt = new Date().toISOString();

  return channelsToSend.map((channel) => {
    const nonce = crypto.randomBytes(3).toString('hex');
    const messageId = `fb-${channel}-${booking.confirmationCode.toLowerCase()}-${nonce}`;

    if (channel === 'whatsapp') {
      const targetPhone = normalizedPhone!;
      const digitsForWa = targetPhone.replace(/\D/g, '');
      const messageBody = [
        `*Aura Stays Kyoto* — Thank you for checking out!`,
        `Hi ${firstName}, we hope you loved your stay at *${booking.stayName}* (${booking.roomName}, ${formatDisplayDate(booking.checkIn)}–${formatDisplayDate(booking.checkOut)}).`,
        `Reply or tap below to share your 1–5★ rating & feedback (Ref: ${booking.confirmationCode}):`,
        feedbackUrl,
      ].join('\n');

      console.info(
        `[Simulated WhatsApp] Feedback invite (${booking.confirmationCode}) sent to ${targetPhone} (${messageId})`
      );

      return {
        messageId,
        channel: 'whatsapp',
        recipient: targetPhone,
        recipientName,
        bookingId: booking.id,
        confirmationCode: booking.confirmationCode,
        stayName: booking.stayName,
        messageBody,
        feedbackUrl,
        actionUrl: `https://wa.me/${digitsForWa}?text=${encodeURIComponent(messageBody)}`,
        status: 'Simulated (Sent)',
        sentAt,
      };
    }

    if (channel === 'sms') {
      const targetPhone = normalizedPhone!;
      const messageBody = `Aura Stays: Thanks for checking out of ${booking.stayName} (${booking.confirmationCode})! Share your 1-5 star rating & review: ${feedbackUrl}`;

      console.info(
        `[Simulated SMS] Feedback invite (${booking.confirmationCode}) sent to ${targetPhone} (${messageId})`
      );

      return {
        messageId,
        channel: 'sms',
        recipient: targetPhone,
        recipientName,
        bookingId: booking.id,
        confirmationCode: booking.confirmationCode,
        stayName: booking.stayName,
        messageBody,
        feedbackUrl,
        actionUrl: `sms:${targetPhone}?body=${encodeURIComponent(messageBody)}`,
        status: 'Simulated (Sent)',
        sentAt,
      };
    }

    const subject = `How was your stay at ${booking.stayName}? Share your rating (${booking.confirmationCode})`;
    const messageBody = [
      `Dear ${recipientName || 'Guest'},`,
      '',
      `Thank you for checking out of ${booking.stayName} (${booking.roomName}, ${formatDisplayDate(booking.checkIn)}–${formatDisplayDate(booking.checkOut)}).`,
      `We would love to hear about your experience. Please take a moment to rate your stay (1–5 stars) and share your feedback:`,
      '',
      `Rate your stay: ${feedbackUrl}`,
      '',
      `Booking Reference: ${booking.confirmationCode}`,
      'Warm regards,',
      'Aura Stays Guest Experience Team',
    ].join('\n');

    console.info(
      `[Simulated Email] Feedback invite (${booking.confirmationCode}) sent to ${recipientEmail} (${messageId})`
    );

    return {
      messageId,
      channel: 'email',
      recipient: recipientEmail,
      recipientName,
      bookingId: booking.id,
      confirmationCode: booking.confirmationCode,
      stayName: booking.stayName,
      subject,
      messageBody,
      feedbackUrl,
      actionUrl: `mailto:${recipientEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(messageBody)}`,
      status: 'Simulated (Sent)',
      sentAt,
    };
  });
}
