'use client';

/**
 * TTS Demo Page
 *
 * Interactive demo page for testing TTS providers without requiring user selection.
 * Tests Kuroshiro conversion and provider availability.
 *
 * Reference: Issue #16, #17, #18
 */

import { useState } from 'react';

interface TestResult {
  input: string;
  output: string;
  latency: number;
  success: boolean;
  error?: string;
}

interface ProviderStatus {
  name: string;
  available: boolean;
  latency?: number;
}

export default function TTSDemoPage() {
  const [testText, setTestText] = useState('清水寺に行きます');
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus[]>([]);
  const [loading, setLoading] = useState(false);

  // Test Kuroshiro conversion
  const testKuroshiro = async () => {
    setLoading(true);
    const start = Date.now();

    try {
      const res = await fetch('/api/tts/custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: testText, to: 'hiragana', fallback: true }),
      });

      const latency = Date.now() - start;
      const data = await res.json();

      const result: TestResult = {
        input: testText,
        output: data.convertedText || 'Error',
        latency,
        success: data.success || false,
      };

      setTestResults((prev) => [result, ...prev.slice(0, 4)]);
    } catch (error) {
      setTestResults((prev) => [{
        input: testText,
        output: 'Error',
        latency: Date.now() - start,
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }, ...prev.slice(0, 4)]);
    } finally {
      setLoading(false);
    }
  };

  // Check provider status
  const checkProviders = async () => {
    const providers: ProviderStatus[] = [];

    // Check Kuroshiro
    try {
      const start = Date.now();
      const res = await fetch('/api/tts/custom');
      const latency = Date.now() - start;
      providers.push({
        name: 'Kuroshiro TTS',
        available: res.ok,
        latency,
      });
    } catch {
      providers.push({ name: 'Kuroshiro TTS', available: false });
    }

    // Check Qwen
    try {
      const start = Date.now();
      const res = await fetch('/api/tts/qwen');
      const latency = Date.now() - start;
      const data = await res.json();
      providers.push({
        name: 'Qwen3-TTS',
        available: data.status === 'active',
        latency,
      });
    } catch {
      providers.push({ name: 'Qwen3-TTS', available: false });
    }

    // VAPI Native (always available if configured)
    providers.push({
      name: 'VAPI Native',
      available: !!process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY,
    });

    setProviderStatus(providers);
  };

  // Quick test buttons
  const quickTests = [
    { text: '清水寺', expected: 'きよみずでら' },
    { text: '金閣寺', expected: 'きんかくじ' },
    { text: '銀閣寺', expected: 'ぎんかくじ' },
    { text: '東京', expected: 'とうきょう' },
    { text: '渋谷', expected: 'しぶや' },
  ];

  return (
    <div className="min-h-screen bg-zinc-100 dark:bg-zinc-950 p-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-zinc-900 dark:text-zinc-100">
            TTS Demo & Testing
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400">
            Test Japanese pronunciation and TTS providers
          </p>
        </div>

        {/* Provider Status */}
        <div className="mb-8 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">
              Provider Status
            </h2>
            <button
              onClick={checkProviders}
              className="rounded bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700"
            >
              Check Status
            </button>
          </div>

          {providerStatus.length === 0 ? (
            <p className="text-zinc-500">Click "Check Status" to test providers</p>
          ) : (
            <div className="space-y-2">
              {providerStatus.map((provider, i) => (
                <div key={i} className="flex items-center justify-between rounded bg-zinc-50 p-3 dark:bg-zinc-800">
                  <div className="flex items-center gap-3">
                    <span
                      className={`h-3 w-3 rounded-full ${
                        provider.available ? 'bg-green-500' : 'bg-red-500'
                      }`}
                    />
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {provider.name}
                    </span>
                  </div>
                  <div className="text-sm text-zinc-500">
                    {provider.available ? (
                      <>Available {provider.latency && `(${provider.latency}ms)`}</>
                    ) : (
                      <span className="text-red-500">Unavailable</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Kuroshiro Test */}
        <div className="mb-8 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 text-xl font-semibold text-zinc-900 dark:text-zinc-100">
            Kuroshiro Conversion Test
          </h2>

          <div className="mb-4">
            <label className="mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Test Text (Japanese)
            </label>
            <input
              type="text"
              value={testText}
              onChange={(e) => setTestText(e.target.value)}
              className="w-full rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              placeholder="Enter Japanese text..."
            />
          </div>

          <div className="mb-4 flex gap-2">
            <button
              onClick={testKuroshiro}
              disabled={loading}
              className="rounded bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:opacity-50"
            >
              {loading ? 'Testing...' : 'Test Conversion'}
            </button>
          </div>

          {/* Quick Tests */}
          <div className="mb-4">
            <p className="mb-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Quick Tests:
            </p>
            <div className="flex flex-wrap gap-2">
              {quickTests.map((test) => (
                <button
                  key={test.text}
                  onClick={() => setTestText(test.text)}
                  className="rounded bg-zinc-200 px-3 py-1 text-sm text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-300"
                >
                  {test.text}
                </button>
              ))}
            </div>
          </div>

          {/* Results */}
          {testResults.length > 0 && (
            <div className="mt-6">
              <h3 className="mb-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Recent Results:
              </h3>
              <div className="space-y-2">
                {testResults.map((result, i) => (
                  <div
                    key={i}
                    className={`rounded border p-3 ${
                      result.success
                        ? 'border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-900/20'
                        : 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/20'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <p className="text-sm text-zinc-600 dark:text-zinc-400">
                          Input: <span className="font-medium text-zinc-900 dark:text-zinc-100">{result.input}</span>
                        </p>
                        <p className="text-sm text-zinc-600 dark:text-zinc-400">
                          Output: <span className={`font-medium ${result.success ? 'text-green-600' : 'text-red-600'}`}>{result.output}</span>
                        </p>
                      </div>
                      <div className="ml-4 text-right">
                        <p className="text-sm text-zinc-500">{result.latency}ms</p>
                        {result.error && (
                          <p className="text-xs text-red-500">{result.error}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Instructions */}
        <div className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-4 text-xl font-semibold text-zinc-900 dark:text-zinc-100">
            Provider Information
          </h2>
          <div className="space-y-4 text-sm">
            <div>
              <h3 className="font-medium text-zinc-900 dark:text-zinc-100">
                VAPI Native (Baseline)
              </h3>
              <p className="text-zinc-600 dark:text-zinc-400">
                Built-in TTS using ElevenLabs/OpenAI. Model-dependent pronunciation.
              </p>
            </div>
            <div>
              <h3 className="font-medium text-zinc-900 dark:text-zinc-100">
                Kuroshiro TTS
              </h3>
              <p className="text-zinc-600 dark:text-zinc-400">
                Preprocesses kanji to kana for improved pronunciation. Uses proper noun fallback.
              </p>
            </div>
            <div>
              <h3 className="font-medium text-zinc-900 dark:text-zinc-100">
                Qwen3-TTS (Local)
              </h3>
              <p className="text-zinc-600 dark:text-zinc-400">
                Local TTS model with native Japanese support. Requires Python server setup.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 text-center">
          <a
            href="/"
            className="text-blue-600 hover:text-blue-700 dark:text-blue-400"
          >
            ← Back to Main Console
          </a>
        </div>
      </div>
    </div>
  );
}
