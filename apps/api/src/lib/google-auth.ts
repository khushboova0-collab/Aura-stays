import { OAuth2Client } from 'google-auth-library';

function getClient(): OAuth2Client {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim()
    ?? `${process.env.APP_URL ?? 'http://localhost:3000'}/api/auth/google/callback`;
  return new OAuth2Client(clientId, clientSecret, redirectUri);
}

export function getGoogleAuthUrl(): string {
  return getClient().generateAuthUrl({
    access_type: 'online',
    scope: ['openid', 'email', 'profile'],
    prompt: 'select_account',
  });
}

export interface GoogleUserInfo {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
}

export async function exchangeCodeForUser(code: string): Promise<GoogleUserInfo> {
  const client = getClient();
  const { tokens } = await client.getToken(code);
  if (!tokens.id_token) throw new Error('No ID token returned from Google.');

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: process.env.GOOGLE_CLIENT_ID?.trim(),
  });
  const payload = ticket.getPayload();
  if (!payload?.sub || !payload?.email) {
    throw new Error('Google ID token missing required fields.');
  }
  return {
    sub: payload.sub,
    email: payload.email,
    email_verified: payload.email_verified ?? false,
    name: payload.name,
  };
}
