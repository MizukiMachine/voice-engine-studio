/**
 * GET /api/health
 * Health check endpoint for Cloud Run
 */

import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/app/lib/supabase';
import { isVapiConfigured } from '@/app/lib/vapi';

export async function GET() {
  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    services: {
      supabase: isSupabaseConfigured(),
      vapi: isVapiConfigured(),
    },
    version: process.env.npm_package_version || '0.1.0',
    environment: process.env.NODE_ENV || 'development',
  };

  return NextResponse.json(health);
}
