import { Gender, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../config/db';
import { env } from '../config/env';
import { sendEmail } from '../config/mailer';
import { signJwt } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { normalizeIndianPhone } from '../utils/ist';

// ─── Validation Schemas ───────────────────────────────────

const phoneSchema = z
  .string()
  .trim()
  .transform((val) => normalizeIndianPhone(val) ?? val)
  .refine((val) => /^\+91[6-9]\d{9}$/.test(val), {
    message: 'Enter a valid 10-digit Indian mobile number (+91).',
  });

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  phone: phoneSchema,
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[A-Z]/, 'Include at least one uppercase letter.')
    .regex(/[0-9]/, 'Include at least one number.'),
  gender: z.nativeEnum(Gender).optional(),
  city: z.string().trim().max(50).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  phone: phoneSchema.optional(),
  gender: z.nativeEnum(Gender).nullable().optional(),
  city: z.string().trim().max(50).nullable().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .regex(/[A-Z]/, 'Include at least one uppercase letter.')
    .regex(/[0-9]/, 'Include at least one number.'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Reset token is required.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .regex(/[A-Z]/, 'Include at least one uppercase letter.')
    .regex(/[0-9]/, 'Include at least one number.'),
});

const safeUserSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  gender: true,
  city: true,
  createdAt: true,
  updatedAt: true,
} as const;

// ─── Handlers ─────────────────────────────────────────────

export async function register(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = req.body as z.infer<typeof registerSchema>;

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email: data.email }, { phone: data.phone }],
      },
      select: { email: true, phone: true },
    });

    if (existing) {
      const field = existing.email === data.email ? 'email address' : 'mobile number';
      throw new AppError(`An account with this ${field} already exists.`, 409, 'USER_EXISTS');
    }

    const passwordHash = await bcrypt.hash(data.password, 12);

    const user = await prisma.user.create({
      data: {
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        passwordHash,
        role: Role.PASSENGER, // Always force PASSENGER on public signup
        gender: data.gender ?? null,
        city: data.city ?? null,
      },
      select: safeUserSelect,
    });

    const token = signJwt({ userId: user.id, role: user.role, email: user.email });

    res.status(201).json({
      success: true,
      message: `Welcome aboard, ${user.fullName}!`,
      data: { token, user },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, password } = req.body as z.infer<typeof loginSchema>;

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.isActive) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const token = signJwt({ userId: user.id, role: user.role, email: user.email });

    res.json({
      success: true,
      message: 'Logged in successfully.',
      data: {
        token,
        user: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
          role: user.role,
          gender: user.gender,
          city: user.city,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: safeUserSelect,
    });

    if (!user) {
      throw new AppError('User not found.', 404);
    }

    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = req.body as z.infer<typeof updateProfileSchema>;

    if (data.phone) {
      const taken = await prisma.user.findFirst({
        where: { phone: data.phone, NOT: { id: req.user!.userId } },
        select: { id: true },
      });
      if (taken) {
        throw new AppError('This mobile number is already linked to another account.', 409);
      }
    }

    const user = await prisma.user.update({
      where: { id: req.user!.userId },
      data: {
        ...(data.fullName !== undefined && { fullName: data.fullName }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.gender !== undefined && { gender: data.gender }),
        ...(data.city !== undefined && { city: data.city }),
      },
      select: safeUserSelect,
    });

    res.json({
      success: true,
      message: 'Profile updated successfully.',
      data: { user },
    });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { currentPassword, newPassword } = req.body as z.infer<
      typeof changePasswordSchema
    >;

    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { id: true, passwordHash: true },
    });

    if (!user) {
      throw new AppError('User not found.', 404);
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      throw new AppError('Your current password is incorrect.', 401, 'WRONG_PASSWORD');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    res.json({
      success: true,
      message: 'Password updated successfully.',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Generates a single-use 15-minute password reset JWT signed with JWT_SECRET + user's passwordHash
 * (so changing the password automatically invalidates the token).
 */
export async function forgotPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email } = req.body as z.infer<typeof forgotPasswordSchema>;
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, fullName: true, email: true, passwordHash: true, isActive: true },
    });

    // Always return generic success to avoid email enumeration
    if (!user || !user.isActive) {
      res.json({
        success: true,
        message: 'If an account exists for that email, a password reset link has been sent.',
      });
      return;
    }

    const secret = `${env.JWT_SECRET}:${user.passwordHash}`;
    const resetToken = jwt.sign({ userId: user.id, purpose: 'pwd_reset' }, secret, {
      expiresIn: '15m',
    });

    const origin = env.CORS_ORIGIN.split(',')[0].trim();
    const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(resetToken)}&email=${encodeURIComponent(user.email)}`;

    const mail = await sendEmail({
      to: user.email,
      subject: 'YatraBus India — Reset Your Password',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
          <div style="background: linear-gradient(90deg,#6d28d9,#ec4899); padding: 20px; color: #fff;">
            <h2 style="margin: 0;">Password Reset Request</h2>
          </div>
          <div style="padding: 24px; color: #0f172a;">
            <p>Namaste <strong>${user.fullName}</strong>,</p>
            <p>Click the button below to reset your YatraBus password. This link expires in <strong>15 minutes</strong> and can be used once.</p>
            <p style="margin: 22px 0;">
              <a href="${resetUrl}" style="background:#7c3aed;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold;">Reset Password</a>
            </p>
            <p style="font-size:12px;color:#64748b;">If you didn't request this, you can safely ignore this email.</p>
          </div>
        </div>
      `,
    });

    res.json({
      success: true,
      message: 'If an account exists for that email, a password reset link has been sent.',
      ...(env.NODE_ENV !== 'production' ? { previewUrl: mail.previewUrl } : {}),
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { token, newPassword } = req.body as z.infer<typeof resetPasswordSchema>;
    const decodedUnverified = jwt.decode(token) as { userId?: string; purpose?: string } | null;

    if (!decodedUnverified?.userId || decodedUnverified.purpose !== 'pwd_reset') {
      throw new AppError('Invalid or expired password reset link.', 400, 'INVALID_RESET_TOKEN');
    }

    const user = await prisma.user.findUnique({
      where: { id: decodedUnverified.userId },
      select: { id: true, passwordHash: true, isActive: true },
    });

    if (!user || !user.isActive) {
      throw new AppError('Invalid or expired password reset link.', 400, 'INVALID_RESET_TOKEN');
    }

    try {
      const secret = `${env.JWT_SECRET}:${user.passwordHash}`;
      jwt.verify(token, secret);
    } catch {
      throw new AppError('This reset link is invalid, expired, or was already used.', 400, 'INVALID_RESET_TOKEN');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    res.json({
      success: true,
      message: 'Password reset successful! You can now log in with your new password.',
    });
  } catch (err) {
    next(err);
  }
}
