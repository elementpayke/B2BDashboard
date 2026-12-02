import { authEnvelope } from "@/lib/apiClient";

/** Normal login response — a real session was created. */
export type LoginSuccess = {
  mfa?: null;
  token_type: string;
  kyb_status: string | null;
  role: string | null;
  user_id: number;
  business_id: number | null;
  wallet_address: string | null;
  /** Present once Mboka enriches login; optional for older responses. */
  business_name?: string | null;
  permissions?: string[];
};

/** Account has 2FA enrolled — no session yet; submit a TOTP (or backup)
 * code to `mfaApi.verify` to complete login. */
export type LoginMfaRequired = { mfa: { status: "required" } };

/** 2FA is mandatory per the cutover policy and this account hasn't enrolled
 * yet — no session yet; complete enrollment (`mfaApi.enrollStart`/
 * `enrollConfirm`) to get one. */
export type LoginMfaSetupRequired = { mfa: { status: "setup_required" } };

export type LoginResult = LoginSuccess | LoginMfaRequired | LoginMfaSetupRequired;

/** Type guard: narrows a `LoginResult` down to its "no session yet" variants. */
export function loginNeedsMfa(
  login: LoginResult,
): login is LoginMfaRequired | LoginMfaSetupRequired {
  return login.mfa != null;
}

export type AuthMeUser = {
  id: number;
  email: string;
  email_verified: boolean;
  kyc_verified: boolean;
};

export type AuthMeBusiness = {
  id: number;
  name: string;
  legal_name: string | null;
  country: string;
  status: string;
  kyb_verified: boolean;
  registration_number: string | null;
};

export type KybSummary = {
  profile: Record<string, unknown> | null;
};

export type AuthMeMfa = {
  enabled: boolean;
  cutover_at: string | null;
  should_remind: boolean;
};

export type AuthMe = {
  user: AuthMeUser;
  principal?: "individual" | "business" | string;
  business: AuthMeBusiness | null;
  role: string | null;
  permissions?: string[];
  memberships?: Array<{
    business_id: number;
    name: string;
    role: string;
    status: string;
  }>;
  kyb_summary: KybSummary | null;
  mfa?: AuthMeMfa;
};

/**
 * Build a partial `auth-me` cache entry from the login response so the
 * dashboard shell (role, KYB chip, business id) can paint before `/me`
 * returns. Full `/me` still replaces this once it settles.
 *
 * Only ever called on the normal (non-MFA) login path — callers must check
 * `login.mfa?.status` first.
 */
export function authMePlaceholderFromLogin(
  login: LoginSuccess,
  email: string,
): AuthMe {
  const businessName =
    (login.business_name && login.business_name.trim()) || "Your business";
  return {
    user: {
      id: login.user_id,
      email: email.trim(),
      email_verified: true,
      kyc_verified: false,
    },
    business:
      typeof login.business_id === "number" && Number.isFinite(login.business_id)
        ? {
            id: login.business_id,
            name: businessName,
            legal_name: null,
            country: "",
            status: "active",
            kyb_verified: login.kyb_status === "approved",
            registration_number: null,
          }
        : null,
    role: login.role,
    kyb_summary: login.kyb_status
      ? { profile: { kyb_status: login.kyb_status } }
      : null,
  };
}

export const authApi = {
  login: (email: string, password: string, turnstileToken?: string) =>
    authEnvelope<LoginResult>("POST", "/api/auth/login", { email, password, turnstileToken }),

  // Unlisted route — public signup is still launch-gated at /api/auth/signup
  // (403). Paired with app/nipishe/mpya/page.tsx; keep names in sync.
  signup: (
    business_name: string,
    email: string,
    password: string,
    country?: string,
    turnstileToken?: string,
  ) =>
    // Ids are null: Mboka creates the business when the email code is entered.
    authEnvelope<{
      business_id: number | null;
      owner_user_id: number | null;
      verification_required: boolean;
    }>(
      "POST",
      "/api/auth/nipishe/mpya",
      { business_name, email, password, country, turnstileToken },
    ),

  me: () => authEnvelope<AuthMe>("GET", "/api/auth/me"),

  logout: () => authEnvelope<null>("POST", "/api/auth/logout"),

  verifyEmail: (email: string, verification_code: string) =>
    authEnvelope<{ ok: boolean }>("POST", "/api/auth/verify-email", { email, verification_code }),

  resendVerification: (email: string) =>
    authEnvelope<{ ok: boolean }>("POST", "/api/auth/resend-verification", { email }),

  forgotPassword: (email: string, turnstileToken?: string) =>
    authEnvelope<{ ok: boolean }>("POST", "/api/auth/forgot-password", { email, turnstileToken }),

  resetPassword: (email: string, token: string, new_password: string) =>
    authEnvelope<{ ok: boolean }>("POST", "/api/auth/reset-password", { email, token, new_password }),
};
