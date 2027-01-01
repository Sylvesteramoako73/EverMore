"use client";

import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Same-origin client: talks to /api/auth on whatever host serves the page.
// The extra field mirrors src/lib/auth.ts so sign up can send the host's phone number.
export const authClient = createAuthClient({
  plugins: [inferAdditionalFields({ user: { phone: { type: "string", required: false } } })],
});
