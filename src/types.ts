import type { OAuthHelpers } from '@cloudflare/workers-oauth-provider';
import type { EmailBinding } from './mail.js';
export interface Env {
  /** Git revision of the deployed build, injected at deploy time; absent locally. */
  BUILD_REVISION?: string;
  PAUSE_REGISTRATION?: string;
  PAUSE_DELIVERY?: string;
  DB: D1Database;
  BOOKS: R2Bucket;
  OAUTH_KV: KVNamespace;
  AUTH_RATE_LIMIT: RateLimit;
  ASSETS: Fetcher;
  EMAIL: EmailBinding;
  ORIGIN: string;
  SENDER: string;
  AUTH_SECRET: string;
  SIGNING_SECRET: string;
  FILE_KEY: string;
  OAUTH_PROVIDER: OAuthHelpers;
}
export interface User {
  id: string;
  name: string;
  sender_alias: string;
  mcp_token_digest?: string | null;
  disabled: number;
  created_at: number;
  default_destination_id: string | null;
  daily_send_limit: number;
  daily_render_limit: number;
}
export interface Destination {
  id: string;
  owner: string;
  label: string;
  email: string;
}
export interface Artifact {
  id: string;
  owner: string;
  kind: 'document' | 'image';
  filename: string;
  type: string;
  sha256: string;
  bytes: number;
  object_key: string;
  generated: number;
  created_at: number;
  expires_at: number;
}
export interface Delivery {
  id: string;
  owner: string;
  send_key: string;
  // Historical verification receipts remain readable; new sends are documents only.
  purpose: 'document' | 'challenge';
  artifact_id: string | null;
  sender?: string | null;
  sha256: string;
  destination_hash: string;
  destination_mask: string;
  destination_id?: string | null;
  default_intent_key?: string | null;
  state: 'submitting' | 'submitted' | 'rejected' | 'unknown';
  provider_id: string | null;
  error_code: string | null;
  resend_of: string | null;
  created_at: number;
  updated_at: number;
}
