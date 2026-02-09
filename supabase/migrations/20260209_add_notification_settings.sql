-- Migration: Add notification and location settings to user_profiles
-- Issue: #35 - Database Schema for Notification & Location Features
-- Date: 2026-02-09

-- Add notification TTS settings
ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS notification_tts_enabled BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS notification_tts_max_length INTEGER DEFAULT 200,
  ADD COLUMN IF NOT EXISTS notification_tts_include_title BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS notification_tts_include_body BOOLEAN DEFAULT true;

-- Add location settings
ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS location_cool_time INTEGER DEFAULT 1800000,
  ADD COLUMN IF NOT EXISTS location_search_radius INTEGER DEFAULT 100;

-- Add comments for documentation
COMMENT ON COLUMN user_profiles.notification_tts_enabled IS 'Enable/disable notification TTS';
COMMENT ON COLUMN user_profiles.notification_tts_max_length IS 'Maximum character count for TTS (default: 200)';
COMMENT ON COLUMN user_profiles.notification_tts_include_title IS 'Include notification title in TTS';
COMMENT ON COLUMN user_profiles.notification_tts_include_body IS 'Include notification body in TTS';
COMMENT ON COLUMN user_profiles.location_cool_time IS 'POI notification cool-time in milliseconds (default: 1800000 = 30 minutes)';
COMMENT ON COLUMN user_profiles.location_search_radius IS 'POI search radius in meters (default: 100)';
