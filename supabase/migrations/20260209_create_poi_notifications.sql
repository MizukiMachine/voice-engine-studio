-- Migration: Create user_poi_notifications table
-- Issue: #35 - Database Schema for Notification & Location Features
-- Date: 2026-02-09

-- Create POI notification history table
CREATE TABLE IF NOT EXISTS user_poi_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  poi_id TEXT NOT NULL,
  poi_name TEXT NOT NULL,
  notified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  latitude REAL NOT NULL,
  longitude REAL NOT NULL
);

-- Create index for efficient cool-time queries
CREATE INDEX IF NOT EXISTS idx_user_poi
  ON user_poi_notifications(user_id, poi_id, notified_at DESC);

-- Add comments for documentation
COMMENT ON TABLE user_poi_notifications IS 'POI notification history for cool-time management';
COMMENT ON COLUMN user_poi_notifications.user_id IS 'Reference to user_profiles.id';
COMMENT ON COLUMN user_poi_notifications.poi_id IS 'Google Places place_id';
COMMENT ON COLUMN user_poi_notifications.poi_name IS 'POI name for reference';
COMMENT ON COLUMN user_poi_notifications.notified_at IS 'When the notification was sent';
COMMENT ON COLUMN user_poi_notifications.latitude IS 'Notification location latitude';
COMMENT ON COLUMN user_poi_notifications.longitude IS 'Notification location longitude';
