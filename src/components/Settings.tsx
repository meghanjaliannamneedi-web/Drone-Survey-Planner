import { useState } from 'react';
import { CheckCircle2, ExternalLink, KeyRound, Loader2, RotateCcw, Shield, Zap } from 'lucide-react';
import { getMapplsClient, getMapplsConnectionInfo } from '../services/mapplsService';
import {
  getEnvMapplsKey,
  getMapplsBaseUrl,
  isValidMapplsPublishableKey,
  saveMapplsBaseUrl,
  saveStoredMapplsKey,
} from '../utils/storage';

interface SettingsProps {
  storedKey: string;
  lowEndMode: boolean;
  onSaveKey: (key: string) => void;
  onToggleLowEnd: (next: boolean) => void;
  onResetAllDemoData: () => void;
}

export function Settings({
  storedKey,
  lowEndMode,
  onSaveKey,
  onToggleLowEnd,
  onResetAllDemoData,
}: SettingsProps) {
  const [keyInput, setKeyInput] = useState(storedKey);
  const [baseUrlInput, setBaseUrlInput] = useState(getMapplsBaseUrl());
  const [feedback, setFeedback] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const envKey = getEnvMapplsKey();
  const info = getMapplsConnectionInfo(storedKey, envKey);

  const handleSave = () => {
    const trimmed = keyInput.trim();
    if (trimmed && !isValidMapplsPublishableKey(trimmed)) {
      setFeedback('Invalid format: Mappls World publishable keys must start with "mpk_".');
      return;
    }
    saveStoredMapplsKey(trimmed);
    saveMapplsBaseUrl(baseUrlInput.trim() || 'https://api.mappls.world');
    onSaveKey(trimmed);
    setTestResult(null);
    setFeedback(trimmed ? 'Publishable key saved in browser local storage.' : 'Stored key cleared.');
  };

  const handleTestConnection = async () => {
    const candidate = keyInput.trim() || envKey;
    if (!isValidMapplsPublishableKey(candidate)) {
      setTestResult({ ok: false, msg: 'Enter a valid mpk_... publishable key first.' });
      return;
    }
    saveMapplsBaseUrl(baseUrlInput.trim() || 'https://api.mappls.world');
    setTesting(true);
    setTestResult(null);
    try {
      const client = getMapplsClient(candidate);
      if (!client) {
        setTestResult({ ok: false, msg: 'Could not initialize Mappls client.' });
        return;
      }
      const res = await client.search.geocode({
        q: 'Hyderabad',
        near: { lat: 17.385, lng: 78.4867 },
        limit: 1,
      });
      const first = res.items?.[0];
      setTestResult({
        ok: true,
        msg: first
          ? `Connected to Mappls World! Sample match: ${first.name}.`
          : 'Connected to Mappls World API (empty result returned).',
      });
    } catch (err) {
      setTestResult({
        ok: false,
        msg:
          err instanceof Error
            ? `Connection failed: ${err.message}. Verify allowed HTTP origin in Mappls Console.`
            : 'Connection failed. Check key validity and origin restrictions.',
      });
    } finally {
      setTesting(false);
    }
  };

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://your-app-origin';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="border-b border-[#1A2535] pb-4">
        <h1 className="font-display text-2xl font-semibold text-[#F5F7FA]">
          Settings & Mappls World Key
        </h1>
        <p className="mt-1 text-sm text-[#9AA5B4]">
          Configure a publishable Mappls World key (<code className="font-mono text-[#B7E3A0]">mpk_…</code>) for live location search, Mappls GL vector tiles, and @mapplsworld/immersive 3D streaming.
        </p>
      </div>

      {/* API Key Security Card */}
      <section className="space-y-4 rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#B7E3A0]" />
            <h2 className="font-display text-base font-semibold text-[#F5F7FA]">
              Mappls Publishable Key Configuration
            </h2>
          </div>
          <span
            className={`text-xs font-medium ${
              info.isValidFormat ? 'text-[#B7E3A0]' : 'text-amber-300'
            }`}
          >
            {info.isValidFormat
              ? `Configured (${info.keySource === 'env' ? 'environment' : 'local storage'})`
              : 'Not configured · Fallback mode active'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs">
            <span className="text-[#C8D3E0]">Publishable Key (mpk_...)</span>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="mpk_your_publishable_key"
              className="w-full rounded-md border border-[#243245] bg-[#080C12] px-3 py-2 font-mono text-xs text-[#F5F7FA] focus:border-[#B7E3A0]/60 focus:outline-none"
            />
          </label>
          <label className="space-y-1.5 text-xs">
            <span className="text-[#C8D3E0]">API Base URL</span>
            <input
              type="text"
              value={baseUrlInput}
              onChange={(e) => setBaseUrlInput(e.target.value)}
              className="w-full rounded-md border border-[#243245] bg-[#080C12] px-3 py-2 font-mono text-xs text-[#F5F7FA] focus:border-[#B7E3A0]/60 focus:outline-none"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSave}
            className="rounded-md bg-[#B7E3A0] px-4 py-2 text-xs font-semibold text-[#080B10] hover:bg-[#c8eda9] transition-colors"
          >
            Save configuration
          </button>
          <button
            type="button"
            onClick={() => {
              void handleTestConnection();
            }}
            disabled={testing}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2B3D54] px-4 py-2 text-xs font-medium text-[#DCE4EE] hover:border-[#7EC4CF]/60 hover:text-[#F5F7FA] disabled:opacity-50 transition-colors"
          >
            {testing && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#7EC4CF]" />}
            <span>{testing ? 'Testing...' : 'Test connection'}</span>
          </button>
          <a
            href="https://developers.mappls.world/console"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-[#7EC4CF] hover:underline"
          >
            <span>Generate key in Mappls Console</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {feedback && (
          <p className="text-xs text-[#B7E3A0]">{feedback}</p>
        )}
        {testResult && (
          <p className={`text-xs ${testResult.ok ? 'text-[#B7E3A0]' : 'text-amber-300'}`}>
            {testResult.msg}
          </p>
        )}

        <div className="rounded-md border border-[#1B2636] bg-[#090E15] p-4 text-xs leading-relaxed text-[#9AA5B4]">
          <div className="mb-2 flex items-center gap-1.5 font-medium text-[#DCE4EE]">
            <Shield className="h-3.5 w-3.5 text-[#B7E3A0]" />
            <span>Origin restriction & security checklist</span>
          </div>
          <ol className="list-decimal space-y-1.5 pl-4">
            <li>Create a publishable key beginning with <code className="font-mono text-[#DCE4EE]">mpk_</code> in the Mappls World Console (never put a secret <code className="font-mono text-[#DCE4EE]">msk_</code> key in frontend code).</li>
            <li>Restrict allowed HTTP origins to <code className="font-mono text-[#B7E3A0]">{currentOrigin}</code> (and <code className="font-mono text-[#DCE4EE]">http://localhost:3000</code> for local development).</li>
            <li>For local builds, copy <code className="font-mono text-[#DCE4EE]">.env.example</code> to <code className="font-mono text-[#DCE4EE]">.env</code> and set <code className="font-mono text-[#DCE4EE]">VITE_MAPPLS_API_KEY</code>. Never commit <code className="font-mono text-[#DCE4EE]">.env</code> to GitHub.</li>
            <li>Note: The application cannot confirm key restriction remotely — verify origin rules directly in your Mappls Console.</li>
          </ol>
        </div>
      </section>

      {/* Rendering & Preferences */}
      <section className="space-y-4 rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Zap className="mt-0.5 h-4 w-4 text-[#7EC4CF]" />
            <div>
              <h2 className="text-sm font-semibold text-[#F5F7FA]">Low-end Device Mode (3D)</h2>
              <p className="mt-0.5 text-xs text-[#9AA5B4]">
                Sets pixel ratio to 1.0, disables shadow maps and antialiasing in the 3D Survey Twin, and passes <code className="font-mono text-[#DCE4EE]">quality: 'low'</code> to <code className="font-mono text-[#DCE4EE]">@mapplsworld/immersive</code>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onToggleLowEnd(!lowEndMode)}
            className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              lowEndMode ? 'bg-amber-400 text-[#080B10]' : 'bg-[#1A2636] text-[#DCE4EE]'
            }`}
          >
            {lowEndMode ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[#1A2535] pt-4">
          <div className="flex items-start gap-3">
            <RotateCcw className="mt-0.5 h-4 w-4 text-[#9AA5B4]" />
            <div>
              <h2 className="text-sm font-semibold text-[#F5F7FA]">Reset Demo Workspace</h2>
              <p className="mt-0.5 text-xs text-[#9AA5B4]">
                Restore the initial sample Indian survey missions, safety checklist, and weather inputs.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onResetAllDemoData}
            className="shrink-0 rounded-md border border-[#34465C] px-3 py-1.5 text-xs font-medium text-[#DCE4EE] hover:border-red-400/60 hover:text-red-300 transition-colors"
          >
            Reset demo data
          </button>
        </div>
      </section>

      <div className="flex items-center gap-2 text-xs text-[#8796A8]">
        <CheckCircle2 className="h-3.5 w-3.5 text-[#B7E3A0]" />
        <span>Mappls SDKs installed: @mapplsworld/maps-gl, @mapplsworld/immersive, @mapplsworld/sdk</span>
      </div>
    </div>
  );
}
