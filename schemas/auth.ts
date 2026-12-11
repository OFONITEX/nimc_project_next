import { z } from 'zod';

export const emailRule = z
  .string()
  .min(1, { message: 'Email address is required' })
  .email({ message: 'Please enter a valid email address' });

export const passwordRule = z
  .string()
  .min(6, { message: 'Password must be at least 6 characters' });

export const loginSchema = z.object({
  email: emailRule,
  password: passwordRule,
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const signupSchema = z.object({
  fullName: z.string().min(2, { message: 'Full name must be at least 2 characters' }),
  email: emailRule,
  password: passwordRule,
});

export type SignupFormValues = z.infer<typeof signupSchema>;

export const signupCategoryEnum = z.enum(
  [
    'Regular user',
    'SIM agent',
    'NIN Agent',
    'Computer Operator',
    'Bank staff',
    'immigration officer',
  ],
  {
    errorMap: () => ({ message: 'Please select a category' }),
  }
);

export type SignupCategory = z.infer<typeof signupCategoryEnum>;

export const fullSignupSchema = z
  .object({
    surname: z.string().min(1, 'Surname is required'),
    firstname: z.string().min(1, 'First name is required'),
    othername: z.string().optional(),
    phoneNumber: z
      .string()
      .min(10, 'Valid phone number is required')
      .regex(
        /^(?:0|\+?234)?[789][01]\d{8}$/,
        'Please enter a valid 11-digit phone number (e.g. 08012345678)'
      ),
    nin: z
      .string()
      .length(11, 'NIN must be exactly 11 digits')
      .regex(/^\d{11}$/, 'NIN must contain only numbers'),
    category: signupCategoryEnum,
    email: emailRule,
    password: passwordRule,
    password_confirmation: z.string().min(6, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.password_confirmation, {
    message: "Passwords don't match",
    path: ['password_confirmation'],
  });

export type FullSignupValues = z.infer<typeof fullSignupSchema>;

export const forgotPasswordSchema = z.object({
  email: emailRule,
});

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: passwordRule,
    password_confirmation: z.string().min(6, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.password_confirmation, {
    message: "Passwords don't match",
    path: ['password_confirmation'],
  });

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;
