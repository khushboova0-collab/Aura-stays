import crypto from 'node:crypto';
import { formatDisplayDate } from '@aura-stays/shared';

export interface BookingEmailDetails {
  id: string;
  confirmationCode: string;
  stayName: string;
  neighborhood: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  checkInTime?: string | null;
  nights: number;
  guests: number;
  totalPaid: number;
  paymentStatus: string;
  paymentLast4: string;
  paymentMethod: string;
  freeCancellation: boolean;
  specialRequest?: string;
}

export interface SimulatedEmailConfirmation {
  messageId: string;
  from: string;
  to: string;
  recipientName: string;
  subject: string;
  status: 'Simulated (Sent)';
  sentAt: string;
  textBody: string;
}

export interface SendSimulatedEmailParams {
  recipientEmail: string;
  recipientName: string;
  booking: BookingEmailDetails;
}

export function sendSimulatedBookingConfirmationEmail(
  params: SendSimulatedEmailParams
): SimulatedEmailConfirmation {
  const { recipientEmail, recipientName, booking } = params;
  const sentAt = new Date().toISOString();
  const nonce = crypto.randomBytes(4).toString('hex');
  const messageId = `<${booking.confirmationCode.toLowerCase()}-${nonce}@mail.aurastays.jp>`;

  const paymentSummary =
    booking.paymentMethod === 'Wallet'
      ? `${booking.paymentStatus} via Digital Wallet`
      : `${booking.paymentStatus} via Card ending in ${booking.paymentLast4}`;

  const cancellationLine = booking.freeCancellation
    ? 'Cancellation Policy: Free cancellation included prior to check-in.'
    : 'Cancellation Policy: Non-refundable atelier rate.';

  const lines = [
    `Dear ${recipientName || 'Guest'},`,
    '',
    `Thank you for reserving with Aura Stays. Your Kyoto stay is confirmed.`,
    '',
    `Confirmation Code: ${booking.confirmationCode}`,
    `Property: ${booking.stayName} (${booking.neighborhood})`,
    `Suite / Room: ${booking.roomName}`,
    `Check-in: ${formatDisplayDate(booking.checkIn)}${booking.checkInTime ? ` from ${booking.checkInTime}` : ''}`,
    `Check-out: ${formatDisplayDate(booking.checkOut)} (${booking.nights} ${booking.nights === 1 ? 'night' : 'nights'})`,
    `Guests: ${booking.guests}`,
    `Total Paid: $${booking.totalPaid.toLocaleString()} USD (${paymentSummary})`,
    cancellationLine,
  ];

  if (booking.specialRequest) {
    lines.push(`Concierge Note: ${booking.specialRequest}`);
  }

  lines.push(
    '',
    'We look forward to welcoming you to Kyoto.',
    'Warm regards,',
    'Aura Stays Concierge Desk'
  );

  const confirmation: SimulatedEmailConfirmation = {
    messageId,
    from: 'Aura Stays Concierge <reservations@aurastays.jp>',
    to: recipientEmail,
    recipientName: recipientName || 'Guest',
    subject: `Booking Confirmed: ${booking.stayName} (${booking.confirmationCode})`,
    status: 'Simulated (Sent)',
    sentAt,
    textBody: lines.join('\n'),
  };

  console.info(
    `[Simulated Email] Confirmation ${booking.confirmationCode} dispatched to ${recipientEmail} (${messageId})`
  );

  return confirmation;
}
