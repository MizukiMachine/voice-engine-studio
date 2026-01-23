import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Lazy-initialized clients
let _supabase: SupabaseClient | null = null;
let _supabaseAdmin: SupabaseClient | null = null;

/**
 * Get Supabase client for client-side operations (respects RLS)
 * Use this in React components and client-side code
 */
export function getSupabase(): SupabaseClient | null {
  if (_supabase) return _supabase;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) return null;

  _supabase = createClient(url, anonKey);
  return _supabase;
}

/**
 * Get Supabase admin client for server-side operations (bypasses RLS)
 * Use this ONLY in API routes and server-side code
 * WARNING: This client has full access to the database
 * Throws error if not configured
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (_supabaseAdmin) return _supabaseAdmin;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL is not configured');
  }
  if (!serviceKey) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured');
  }

  _supabaseAdmin = createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  return _supabaseAdmin;
}

/**
 * Check if Supabase is configured
 */
export function isSupabaseConfigured(): boolean {
  return !!(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

/**
 * Database types for Voice Engine
 */
export interface UserProfile {
  id: string;
  name: string;
  voice_profile_blob: string | null;
  created_at: string;
}

export interface UserMemory {
  id: string;
  user_id: string;
  fact: string;
  source: string | null;
  created_at: string;
}

/**
 * Fetch user profile by ID
 */
export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from('user_profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') {
      return null; // Not found
    }
    throw error;
  }
  return data;
}

/**
 * Fetch user memories (facts) by user ID
 */
export async function getUserMemories(
  userId: string,
  limit = 50
): Promise<UserMemory[]> {
  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from('user_memories')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }
  return data || [];
}

/**
 * Create a new user profile
 */
export async function createUserProfile(
  name: string,
  voiceProfileBlob?: string
): Promise<UserProfile> {
  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from('user_profiles')
    .insert({
      name,
      voice_profile_blob: voiceProfileBlob || null,
    })
    .select()
    .single();

  if (error) {
    throw error;
  }
  return data;
}

/**
 * Save a memory (fact) for a user
 */
export async function saveUserMemory(
  userId: string,
  fact: string,
  source: string = 'explicit'
): Promise<UserMemory> {
  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from('user_memories')
    .insert({
      user_id: userId,
      fact,
      source,
    })
    .select()
    .single();

  if (error) {
    throw error;
  }
  return data;
}
