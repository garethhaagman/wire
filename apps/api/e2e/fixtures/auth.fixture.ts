import { sessionCookieFrom, TestClient } from "../support/client.js";
import { getTestEnvironment } from "../support/environment.js";
import { uniqueEmail } from "../support/factories/user.js";

export interface AuthContext {
  client: TestClient;
  cookie: string;
  user: { email: string; id: string; name: string };
}

/** @public Parameter type of withAuthedUser(); callers pass object literals, never import this by name. */
export interface SignUpInput {
  email?: string;
  name?: string;
  password?: string;
}

/**
 * Signs up a new user through the real HTTP sign-up route (Better Auth's
 * email/password flow), exactly the path a real client takes, and returns
 * a session cookie ready to attach to subsequent requests. Deliberately
 * HTTP, not an in-process Better Auth API call: the session cookie Better
 * Auth mints is the actual thing this fixture needs to hand back, and going
 * through the real route is the only way to get a genuine Set-Cookie
 * header rather than reconstructing one by hand.
 */
export async function withAuthedUser(
  input: SignUpInput = {}
): Promise<AuthContext> {
  const env = await getTestEnvironment();
  const client = new TestClient(env.baseUrl);

  const email = input.email ?? uniqueEmail();
  const name = input.name ?? "E2E Test User";
  const password = input.password ?? "wire-e2e-test-password";

  const res = await fetch(`${env.baseUrl}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, name }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Sign-up failed for ${email}: ${res.status} ${text.slice(0, 500)}`
    );
  }

  const cookie = sessionCookieFrom(res.headers);
  const body = (await res.json()) as { user: { id: string } };

  return {
    client,
    cookie,
    user: { id: body.user.id, email, name },
  };
}
