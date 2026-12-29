// The TensorPass site key, put in at build time from AI_CONNECT_SITE_KEY (see scripts/ng.mjs). Without one, visitors
// need AI Wallet or an account to chat.

declare const AI_CONNECT_SITE_KEY: string;

export const SITE_KEY: string | undefined = AI_CONNECT_SITE_KEY || undefined;
