import { createAuthClient } from "better-auth/react";

/** The API to sign in to. Undefined makes the reference read-only. */
export const API_URL: string | undefined =
  import.meta.env.VITE_API_URL || undefined;

export const { signIn, signOut, useSession } = createAuthClient(
  API_URL ? { baseURL: API_URL } : {}
);
