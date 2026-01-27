/**
 * Logging Utility
 * REQUIREMENTS_v3: X-Trace-ID を含む構造化ログ
 *
 * Google Cloud Logging 互換のログ形式
 */

import { headers } from 'next/headers';

/**
 * ログレベル
 */
export enum LogLevel {
  DEBUG = 'DEBUG',
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR',
}

/**
 * 構造化ログエントリ
 */
interface LogEntry {
  severity: LogLevel;
  message: string;
  traceId?: string;
  userId?: string;
  endpoint?: string;
  method?: string;
  statusCode?: number;
  duration?: number;
  error?: {
    message: string;
    stack?: string;
    code?: string;
  };
  [key: string]: any;
}

/**
 * 構造化ログを出力する
 */
function log(entry: LogEntry) {
  // Cloud Logging 形式で出力
  // https://cloud.google.com/logging/docs/structured-logging
  console.log(JSON.stringify(entry));
}

/**
 * リクエストからトレースIDを取得する
 * APIルートから呼び出す場合は await してください
 */
export async function getTraceId(): Promise<string | undefined> {
  try {
    const headersList = await headers();
    return headersList.get('x-trace-id') || undefined;
  } catch {
    return undefined;
  }
}

/**
 * デバッグログ
 */
export function logDebug(message: string, metadata?: Record<string, any>) {
  log({
    severity: LogLevel.DEBUG,
    message,
    ...metadata,
  });
}

/**
 * インフォメーションログ
 */
export function logInfo(message: string, metadata?: Record<string, any>) {
  log({
    severity: LogLevel.INFO,
    message,
    ...metadata,
  });
}

/**
 * 警告ログ
 */
export function logWarn(message: string, metadata?: Record<string, any>) {
  log({
    severity: LogLevel.WARN,
    message,
    ...metadata,
  });
}

/**
 * エラーログ
 */
export function logError(
  message: string,
  error?: Error | { message: string; code?: string },
  metadata?: Record<string, any>
) {
  log({
    severity: LogLevel.ERROR,
    message,
    error: error
      ? {
          message: error.message,
          stack: error instanceof Error ? error.stack : undefined,
          code: 'code' in error ? error.code : undefined,
        }
      : undefined,
    ...metadata,
  });
}

/**
 * APIリクエストログ (開始)
 */
export function logRequestStart(
  endpoint: string,
  method: string,
  traceId?: string,
  userId?: string,
  metadata?: Record<string, any>
) {
  logInfo(`${method} ${endpoint} - Started`, {
    endpoint,
    method,
    traceId,
    userId,
    ...metadata,
  });
}

/**
 * APIリクエストログ (完了)
 */
export function logRequestComplete(
  endpoint: string,
  method: string,
  statusCode: number,
  duration: number,
  traceId?: string,
  userId?: string
) {
  logInfo(`${method} ${endpoint} - Completed`, {
    endpoint,
    method,
    statusCode,
    duration,
    traceId,
    userId,
  });
}

/**
 * APIリクエストログ (エラー)
 */
export function logRequestError(
  endpoint: string,
  method: string,
  error: Error | { message: string; code?: string },
  traceId?: string,
  userId?: string
) {
  logError(`${method} ${endpoint} - Failed`, error, {
    endpoint,
    method,
    traceId,
    userId,
  });
}
