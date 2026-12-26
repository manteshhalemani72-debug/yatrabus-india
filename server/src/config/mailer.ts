import nodemailer, { Transporter } from 'nodemailer';
import { env } from './env';

let cachedTransporter: Transporter | null = null;
let usingEthereal = false;

async function getTransporter(): Promise<{ transporter: Transporter; isEthereal: boolean } | null> {
  if (cachedTransporter) {
    return { transporter: cachedTransporter, isEthereal: usingEthereal };
  }

  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
    cachedTransporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
    usingEthereal = false;
    return { transporter: cachedTransporter, isEthereal: false };
  }

  // Dev fallback: auto-create an Ethereal test inbox
  try {
    const testAccount = await nodemailer.createTestAccount();
    cachedTransporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    usingEthereal = true;
    return { transporter: cachedTransporter, isEthereal: true };
  } catch (err) {
    console.warn('⚠️ Email transport unavailable (will log email summary instead):', (err as Error).message);
    return null;
  }
}

export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  attachments?: Array<{ filename: string; content: Buffer; contentType: string }>;
}

export async function sendEmail(options: SendMailOptions): Promise<{
  sent: boolean;
  previewUrl: string | null;
}> {
  try {
    const ctx = await getTransporter();
    if (!ctx) {
      console.log(`📧 [EMAIL LOG] To: ${options.to} | Subject: ${options.subject}`);
      return { sent: true, previewUrl: null };
    }

    const info = await ctx.transporter.sendMail({
      from: env.EMAIL_FROM,
      to: options.to,
      subject: options.subject,
      html: options.html,
      attachments: options.attachments,
    });

    const previewUrl = ctx.isEthereal
      ? nodemailer.getTestMessageUrl(info) || null
      : null;

    if (previewUrl) {
      console.log(`📧 Confirmation email preview URL: ${previewUrl}`);
    }
    return { sent: true, previewUrl };
  } catch (err) {
    console.error('⚠️ Failed to send email:', (err as Error).message);
    return { sent: false, previewUrl: null };
  }
}
