'use client';

import { useState } from 'react';

interface TestResult {
  mode: string;
  kanji: string;
  expected: string;
  actual: string;
  accuracy: number;
  ttsLatency: number;
  e2eLatency: number;
  notes: string;
}

const TEST_CASES = [
  { kanji: '清水寺', expected: 'きよみずでら' },
  { kanji: '金閣寺', expected: 'きんかくじ' },
  { kanji: '銀閣寺', expected: 'ぎんかくじ' },
  { kanji: '浅草寺', expected: 'せんそうじ' },
  { kanji: '秋葉原', expected: 'あきはばら' },
];

const MODES = ['1a', '1b', 'qwen'];

export default function PronunciationTestPage() {
  const [selectedMode, setSelectedMode] = useState<string>('1a');
  const [results, setResults] = useState<TestResult[]>([]);
  const [currentTestIndex, setCurrentTestIndex] = useState(0);

  const currentTestCase = TEST_CASES[currentTestIndex]!;

  const handleAccuracyChange = (accuracy: number) => {
    const existingIndex = results.findIndex(
      (r) => r.mode === selectedMode && r.kanji === currentTestCase.kanji
    );
    const newResult: TestResult = {
      mode: selectedMode,
      kanji: currentTestCase.kanji,
      expected: currentTestCase.expected,
      actual: '',
      accuracy,
      ttsLatency: 0,
      e2eLatency: 0,
      notes: '',
    };
    if (existingIndex >= 0) {
      const updated = [...results];
      updated[existingIndex] = { ...updated[existingIndex], accuracy } as TestResult;
      setResults(updated);
    } else {
      setResults([...results, newResult]);
    }
  };

  const exportResults = () => {
    const markdown = generateMarkdownReport(results);
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pronunciation-test-results.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-zinc-50 p-8 dark:bg-zinc-900">
      <div className="mx-auto max-w-4xl">
        <h1 className="mb-8 text-3xl font-bold text-zinc-900 dark:text-zinc-100">
          日本語発音 A/B テスト (REQUIREMENTS_v3)
        </h1>

        <div className="mb-8 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-800">
          <h2 className="mb-4 text-xl font-semibold text-zinc-900 dark:text-zinc-100">モード選択</h2>
          <div className="flex gap-4">
            {MODES.map((mode) => (
              <button
                key={mode}
                onClick={() => setSelectedMode(mode)}
                className={selectedMode === mode
                  ? 'bg-blue-600 text-white rounded px-4 py-2 font-medium'
                  : 'bg-zinc-200 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-300 rounded px-4 py-2 font-medium'}
              >
                {mode === '1a' ? 'OpenAI Realtime' : mode === '1b' ? 'ElevenLabs' : 'Qwen'}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-8 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-800">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">
              テストケース {currentTestIndex + 1} / {TEST_CASES.length}
            </h2>
            <div className="flex gap-2">
              <button
                onClick={() => setCurrentTestIndex(Math.max(0, currentTestIndex - 1))}
                disabled={currentTestIndex === 0}
                className="rounded bg-zinc-200 px-4 py-2 disabled:opacity-50 dark:bg-zinc-700"
              >
                前へ
              </button>
              <button
                onClick={() => setCurrentTestIndex(Math.min(TEST_CASES.length - 1, currentTestIndex + 1))}
                disabled={currentTestIndex === TEST_CASES.length - 1}
                className="rounded bg-zinc-200 px-4 py-2 disabled:opacity-50 dark:bg-zinc-700"
              >
                次へ
              </button>
            </div>
          </div>

          <div className="mb-6 text-center">
            <div className="mb-4 text-6xl font-bold text-zinc-900 dark:text-zinc-100">
              {currentTestCase.kanji}
            </div>
            <div className="text-xl text-zinc-600 dark:text-zinc-400">
              期待読み: <span className="font-medium">{currentTestCase.expected}</span>
            </div>
          </div>

          <div className="mb-6">
            <h3 className="mb-3 font-medium text-zinc-900 dark:text-zinc-100">発音正確度 (1-5)</h3>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((score) => (
                <button
                  key={score}
                  onClick={() => handleAccuracyChange(score)}
                  className={results.find(
                    (r) => r.mode === selectedMode && r.kanji === currentTestCase.kanji
                  )?.accuracy === score
                    ? 'bg-green-600 text-white flex-1 rounded py-3 text-center font-medium'
                    : 'bg-zinc-200 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-300 flex-1 rounded py-3 text-center font-medium'}
                >
                  {score}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block font-medium text-zinc-900 dark:text-zinc-100">
              メモ (実際の発音、問題点など)
            </label>
            <textarea
              className="w-full rounded border border-zinc-300 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900"
              rows={3}
              placeholder="実際の発音を記入..."
              value={results.find(
                (r) => r.mode === selectedMode && r.kanji === currentTestCase.kanji
              )?.notes || ''}
              onChange={(e) => {
                const existingIndex = results.findIndex(
                  (r) => r.mode === selectedMode && r.kanji === currentTestCase.kanji
                );
                if (existingIndex >= 0) {
                  const updated = [...results];
                  updated[existingIndex] = { ...updated[existingIndex], notes: e.target.value } as TestResult;
                  setResults(updated);
                } else {
                  setResults([...results, {
                    mode: selectedMode,
                    kanji: currentTestCase.kanji,
                    expected: currentTestCase.expected,
                    actual: '',
                    accuracy: 0,
                    ttsLatency: 0,
                    e2eLatency: 0,
                    notes: e.target.value,
                  }]);
                }
              }}
            />
          </div>
        </div>

        <div className="mb-8 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-800">
          <h2 className="mb-4 text-xl font-semibold text-zinc-900 dark:text-zinc-100">結果サマリー</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-700">
                <th className="px-4 py-2 text-left">モード</th>
                <th className="px-4 py-2 text-left">漢字</th>
                <th className="px-4 py-2 text-left">期待</th>
                <th className="px-4 py-2 text-center">正確度</th>
              </tr>
            </thead>
            <tbody>
              {results.map((result, index) => (
                <tr key={index} className="border-b border-zinc-100 dark:border-zinc-800">
                  <td className="px-4 py-2">{result.mode}</td>
                  <td className="px-4 py-2">{result.kanji}</td>
                  <td className="px-4 py-2">{result.expected}</td>
                  <td className="px-4 py-2 text-center">
                    <span className={result.accuracy >= 4
                      ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 rounded px-2 py-1'
                      : result.accuracy >= 3
                        ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200 rounded px-2 py-1'
                        : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200 rounded px-2 py-1'}>
                      {result.accuracy || '-'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-6">
            <button
              onClick={exportResults}
              disabled={results.length === 0}
              className="rounded bg-blue-600 px-6 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              結果をエクスポート (Markdown)
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-800">
          <h2 className="mb-4 text-xl font-semibold text-zinc-900 dark:text-zinc-100">テスト手順</h2>
          <ol className="list-inside list-decimal space-y-2 text-zinc-700 dark:text-zinc-300">
            <li>モードを選択 (1a, 1b, qwen)</li>
            <li>メインページでセッションを開始</li>
            <li>漢字のテキストを発話</li>
            <li>TTSの出力を聴いて正確度を評価 (1-5)</li>
            <li>メモに実際の発音を記録</li>
            <li>全テストケース×全モードで繰り返し</li>
            <li>結果をエクスポート</li>
          </ol>
        </div>
      </div>
    </div>
  );
}

function generateMarkdownReport(results: TestResult[]): string {
  let markdown = '# 日本語発音 A/B テスト結果\n\n';
  markdown += '**日時**: ' + new Date().toISOString() + '\n\n';
  markdown += '## 結果サマリー\n\n';

  const MODE_NAMES: Record<string, string> = {
    '1a': 'OpenAI Realtime',
    '1b': 'ElevenLabs',
    'qwen': 'Qwen (ローカル)',
  };

  ['1a', '1b', 'qwen'].forEach((mode) => {
    const modeResults = results.filter((r) => r.mode === mode);
    if (modeResults.length === 0) return;
    const avgAccuracy = modeResults.reduce((sum, r) => sum + r.accuracy, 0) / modeResults.length;
    const correctCount = modeResults.filter((r) => r.accuracy >= 4).length;

    markdown += '### ' + MODE_NAMES[mode] + ' (' + mode + ')\n';
    markdown += '- 平均正確度: ' + avgAccuracy.toFixed(1) + '/5\n';
    markdown += '- 正確率: ' + correctCount + '/' + modeResults.length + '\n\n';
  });

  markdown += '## 推奨事項\n\n';
  markdown += '**本番モード推奨**: テスト結果に基づいて決定\n\n';

  return markdown;
}
