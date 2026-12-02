import nodemailer from 'nodemailer';
import { PaymentLedgerEntry } from '../payments/ledgerService';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '465'),
  secure: process.env.SMTP_PORT === '465' || process.env.SMTP_PORT === '465',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export function isEmailConfigured(): boolean {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendTransactionalEmail(
  to: string,
  subject: string,
  html: string
): Promise<{ sent: boolean; configured: boolean; messageId?: string; error?: string }> {
  if (!isEmailConfigured()) {
    console.warn(`[Email Service] SMTP credentials not configured. Email not sent to: ${to}`);
    return { sent: false, configured: false, error: 'SMTP_USER and SMTP_PASS are not configured on the server.' };
  }

  try {
    const info = await transporter.sendMail({
      from: `"NVIEL Platform" <${process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER}>`,
      to,
      subject,
      html,
    });
    console.log(`[Email Service] Message sent to ${to}: ${info.messageId}`);
    return { sent: true, configured: true, messageId: info.messageId };
  } catch (error: any) {
    console.error(`[Email Service] Error sending email to ${to}:`, error);
    return { sent: false, configured: true, error: error?.message || 'SMTP send failed.' };
  }
}

export const sendOrderUpdateEmail = async (entry: PaymentLedgerEntry, updateType: 'CONFIRMATION' | 'DISPATCHED' | 'OUT_FOR_DELIVERY' | 'DELIVERED') => {
  const customerEmail = entry.customerEmail;
  if (!customerEmail) {
    console.warn(`[Email Service] No customerEmail found for transaction ${entry.transactionId}. Cannot send ${updateType} email.`);
    return;
  }

  let subject = '';
  let htmlBody = '';
  const orderDetails = `
    <p><strong>Order ID:</strong> ${entry.orderId}</p>
    <p><strong>Item:</strong> ${entry.orderTitle}</p>
    <p><strong>Total Amount:</strong> ₹${entry.grossAmountRupees}</p>
    <p><strong>Creator:</strong> ${entry.creatorName}</p>
  `;

  switch (updateType) {
    case 'CONFIRMATION':
      subject = `Order Confirmation - ${entry.orderTitle}`;
      htmlBody = `
        <h2>Thank you for your order, ${entry.customerName}!</h2>
        <p>Your payment has been confirmed and the creator has been notified.</p>
        ${orderDetails}
        <p>We'll notify you once your order is dispatched.</p>
      `;
      break;
    case 'DISPATCHED':
      subject = `Order Dispatched - ${entry.orderTitle}`;
      htmlBody = `
        <h2>Great news, ${entry.customerName}!</h2>
        <p>Your order has been dispatched and is on its way.</p>
        ${orderDetails}
        <p>We'll let you know when it's out for delivery.</p>
      `;
      break;
    case 'OUT_FOR_DELIVERY':
      subject = `Order Out for Delivery - ${entry.orderTitle}`;
      htmlBody = `
        <h2>Your order is arriving soon, ${entry.customerName}!</h2>
        <p>Your order is currently out for delivery and should arrive today.</p>
        ${orderDetails}
      `;
      break;
    case 'DELIVERED':
      subject = `Order Delivered - ${entry.orderTitle}`;
      htmlBody = `
        <h2>Your order has been delivered, ${entry.customerName}!</h2>
        <p>We hope you love your custom item.</p>
        ${orderDetails}
        <p>Please log in to confirm the delivery so we can release the payment to the creator.</p>
      `;
      break;
    default:
      return;
  }

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
      <div style="text-align: center; padding: 20px 0;">
        <h1 style="color: #4A5568;">NVIEL Personalization</h1>
      </div>
      <div style="background-color: #f7fafc; padding: 20px; border-radius: 8px;">
        ${htmlBody}
      </div>
      <div style="text-align: center; padding: 20px 0; color: #a0aec0; font-size: 12px;">
        <p>This is an automated transactional email from the NVIEL platform.</p>
      </div>
    </div>
  `;

  await sendTransactionalEmail(customerEmail, subject, html);
};
