import "server-only";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db, schema } from "@/db";
import { sendEmail } from "@/lib/email/send";
import { emails } from "@/lib/email/templates";
import { emailVerificationRequired, env, isProduction } from "@/lib/env";
import { normalizePhone, PHONE_ERROR } from "@/lib/phone";
import { alertOwnerOfSignup } from "@/server/host-alerts";

const google =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } }
    : undefined;

export const isGoogleEnabled = Boolean(google);

const devSlack = isProduction ? 1 : 10;

// A short welcome that tells people what to do next. It must never break sign up, so failures are only logged.
async function sendWelcome(user: { email: string; name: string }) {
  try {
    await sendEmail(emails.welcome(user.email, user.name, new URL("/dashboard", env.APP_URL).toString()));
  } catch (error) {
    console.error("[email] welcome email failed", error);
  }
}

export const auth = betterAuth({
  appName: "EverMore",
  baseURL: env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),
  user: {
    additionalFields: {
      // `input: false` means sign-up and profile updates can never set these.
      role: { type: "string", defaultValue: "user", input: false },
      suspendedAt: { type: "date", required: false, input: false },
      // The host's own phone. Required on the email sign up form; Google sign ups add it right after.
      phone: { type: "string", required: false, input: true },
    },
  },
  // Google sign ups arrive already verified; email sign ups get the welcome once they confirm (see emailVerification).
  databaseHooks: {
    user: {
      create: {
        before: async (user, ctx) => {
          const phone = normalizePhone(typeof user.phone === "string" ? user.phone : null);
          if (user.phone && !phone) throw new APIError("BAD_REQUEST", { message: PHONE_ERROR });
          if (!phone && ctx?.path === "/sign-up/email") throw new APIError("BAD_REQUEST", { message: "Please add your phone number." });
          return { data: { ...user, phone } };
        },
        after: async (user) => {
          if (user.emailVerified || !emailVerificationRequired) await sendWelcome(user);
          await alertOwnerOfSignup({ id: user.id, name: user.name, email: user.email, phone: (user.phone as string | null) ?? null });
        },
      },
      update: {
        // Only our own phone form changes the number, but keep anything that reaches here tidy too.
        before: async (data) => {
          if (!("phone" in data)) return;
          const phone = normalizePhone(typeof data.phone === "string" ? data.phone : null);
          if (data.phone && !phone) throw new APIError("BAD_REQUEST", { message: PHONE_ERROR });
          return { data: { ...data, phone } };
        },
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: emailVerificationRequired,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail(emails.resetPassword(user.email, user.name, url));
    },
  },
  emailVerification: {
    sendOnSignUp: emailVerificationRequired,
    autoSignInAfterVerification: true,
    afterEmailVerification: async (user) => {
      await sendWelcome(user);
    },
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail(emails.verifyEmail(user.email, user.name, url));
    },
  },
  socialProviders: google,
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    // Strict in production; ten times looser locally so testing sign-ups doesn't lock you out.
    customRules: {
      "/sign-in/email": { window: 60, max: 5 * devSlack },
      "/sign-up/email": { window: 60 * 10, max: 5 * devSlack },
      "/request-password-reset": { window: 60 * 10, max: 3 * devSlack },
      "/send-verification-email": { window: 60 * 10, max: 3 * devSlack },
    },
  },
  advanced: {
    useSecureCookies: isProduction,
    ipAddress: env.TRUSTED_IP_HEADER ? { ipAddressHeaders: [env.TRUSTED_IP_HEADER] } : undefined,
  },
  // Must be last: lets server actions set auth cookies.
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
