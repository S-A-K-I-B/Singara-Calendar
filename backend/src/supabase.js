import { createClient } from '@supabase/supabase-js';

// Supabase is entirely optional. If these env vars aren't set (e.g. running
// locally without a Supabase project), the rest of the app falls back to
// the local JSON file + local disk uploads it always used. Set both vars
// (on Render, or in a local .env you don't commit) to switch persistence
// over to Supabase's free Postgres + Storage instead.
export const SUPABASE_URL = process.env.SUPABASE_URL || null;
export const SUPABASE_KEY = process.env.SUPABASE_KEY || null;
export const SUPABASE_BUCKET = process.env.SUPABASE_BUCKET || 'photos';

export const supabaseEnabled = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const supabase = supabaseEnabled ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;