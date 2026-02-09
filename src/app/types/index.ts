/**
 * Notification & Location Types
 * Issue: #36 - Type Definitions and Utility Libraries
 */

// Re-export shared types from main types file
export * from '@/app/types';

/**
 * Notification TTS Settings
 */
export interface NotificationTTSSettings {
  enabled: boolean;
  maxLength: number;
  includeTitle: boolean;
  includeBody: boolean;
}

/**
 * Location Settings
 */
export interface LocationSettings {
  coolTime: number;  // milliseconds
  searchRadius: number;  // meters
}

/**
 * User Settings (Notification + Location)
 */
export interface UserSettings {
  notification: NotificationTTSSettings;
  location: LocationSettings;
}

/**
 * POI (Point of Interest)
 */
export interface POI {
  place_id: string;
  name: string;
  address: string;
  types: string[];
  rating?: number;
  reviewCount?: number;
}

/**
 * POI with Description and TTS
 */
export interface POIWithDescription extends POI {
  description: string;
  audio?: string;  // base64 encoded audio
}

/**
 * POI Notification History
 */
export interface POINotification {
  id: string;
  user_id: string;
  poi_id: string;
  poi_name: string;
  notified_at: string;
  latitude: number;
  longitude: number;
}

/**
 * Cool-time Check Result
 */
export interface CoolTimeCheckResult {
  inCoolTime: boolean;
  remainingTime?: number;  // milliseconds
  lastNotification?: {
    poi_name: string;
    notified_at: string;
  };
}

/**
 * TTS Response
 */
export interface TTSResponse {
  text: string;
  audio: string;  // base64 encoded audio
}

/**
 * Notification Simulator Response
 */
export interface NotificationSimulatorResponse {
  success: boolean;
  skipped?: boolean;
  reason?: string;
  notification?: {
    type: 'message' | 'calendar' | 'reminder' | 'alert' | 'custom';
    title?: string;
    content: string;
    appName?: string;
  };
  tts?: TTSResponse;
}

/**
 * Location Simulator Response
 */
export interface LocationSimulatorResponse {
  success: boolean;
  skipped?: boolean;
  reason?: string;
  remainingTime?: number;
  lastNotification?: {
    poi_name: string;
    notified_at: string;
  };
  places?: POI[];
  poi?: POIWithDescription;
  count?: number;
  searchRadius?: number;
}
