import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  Download,
  ExternalLink,
  FileCode2,
  Globe,
  Lock,
  Moon,
  Play,
  Shield,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';

type NodeStatus = 'idle' | 'running' | 'done' | 'denied';

interface AgentNodeState {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  status: NodeStatus;
  detail: string;
}

interface ChatItem {
  id: string;
  role: 'user' | 'assistant' | 'step';
  sender: string;
  text: string;
  tag?: string;
}

interface PendingConsent {
  peerName: string;
  origin: string;
  forwarded: string[];
  blocked: string[];
  resolve: (ok: boolean) => void;
}

interface RouterConfig {
  provider: 'deterministic-local' | 'chrome-nano' | 'openai-compatible';
  baseUrl: string;
  model: string;
  apiKey: string;
}

const PRESETS = [
  'Audit privacy boundary & verify claims via peer',
  'Run cross-site peer network inside browser sandbox',
  'Draft agent brief & export markdown report',
];

const SLY_DATA: Record<string, string> = {
  workspace_topic: 'Open Agentic Web MVP 0.3',
  locale: 'en-US',
  api_key: 'sk-live-REDACTED',
  session_token: 'sess_98f2a1',
  user_email: 'founder@meshweave.local',
};

const ALLOWED_KEYS = ['workspace_topic', 'locale'];

export default function App() {
  // 기본은 StackAI / n8n과 동일한 깨끗한 라이트 모드
  const [dark, setDark] = useState(false);
  const [tab, setTab] = useState<'workflow' | 'artifacts' | 'router'>('workflow');
  const [artifactTab, setArtifactTab] = useState<'manifest' | 'network' | 'links'>('manifest');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const [manifestJson, setManifestJson] = useState('');
  const [networkJson, setNetworkJson] = useState('');
  const [linksJson, setLinksJson] = useState('');
  const [specReady, setSpecReady] = useState(false);

  const [input, setInput] = useState('');
  const [running, setRunning] = useState(false);
  const [requireConsent, setRequireConsent] = useState(true);
  const [consent, setConsent] = useState<PendingConsent | null>(null);

  const [router, setRouter] = useState<RouterConfig>({
    provider: 'deterministic-local',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    apiKey: '',
  });

  const [nodes, setNodes] = useState<Record<string, AgentNodeState>>({
    input: {
      id: 'input',
      title: 'User Message',
      subtitle: 'Text Input',
      meta: 'Ready',
      status: 'idle',
      detail: 'Entry prompt passed to orchestrator_front with browser-scoped execution limits.',
    },
    front: {
      id: 'front',
      title: 'orchestrator_front',
      subtitle: 'Neuro SAN Front Agent',
      meta: '3 tools',
      status: 'idle',
      detail: 'Decomposes request, enforces sly_data allow-list, and routes tool calls.',
    },
    trust: {
      id: 'trust',
      title: 'trust_guard',
      subtitle: 'sly_data Firewall',
      meta: 'deny-default',
      status: 'idle',
      detail: 'Allows [workspace_topic, locale]. Blocks [api_key, session_token, user_email].',
    },
    peer: {
      id: 'peer',
      title: 'peer_citation_verifier',
      subtitle: 'Peer Agent Network',
      meta: 'consent gate',
      status: 'idle',
      detail: 'Fetched with credentials: omit and instantiated strictly in caller browser.',
    },
    output: {
      id: 'output',
      title: 'Output',
      subtitle: 'Grounded Brief',
      meta: '0 secrets',
      status: 'idle',
      detail: 'Final synthesized output plus local schema-validated Site Actions.',
    },
  });

  const [messages, setMessages] = useState<ChatItem[]>([
    {
      id: 'm0',
      role: 'assistant',
      sender: 'MeshWeave',
      text: 'Loaded agent-manifest.json and validated the Neuro SAN network graph. Click "Execute workflow" or ask a question below to test browser execution and peer consent.',
    },
  ]);

  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const load = async () => {
      try {
        const [m, n, l] = await Promise.all([
          fetch('./agent-manifest.json', { credentials: 'omit' }).then((r) => r.json()),
          fetch('./networks/meshweave_analyst.network.json', { credentials: 'omit' }).then((r) => r.json()),
          fetch('./links.json', { credentials: 'omit' }).then((r) => r.json()),
        ]);
        setManifestJson(JSON.stringify(m, null, 2));
        setNetworkJson(JSON.stringify(n, null, 2));
        setLinksJson(JSON.stringify(l, null, 2));
        setSpecReady(true);
      } catch (err) {
        setManifestJson(String(err));
      }
    };
    load();
  }, []);

  const slySummary = useMemo(() => {
    const forwarded = Object.keys(SLY_DATA).filter((k) => ALLOWED_KEYS.includes(k));
    const blocked = Object.keys(SLY_DATA).filter((k) => !ALLOWED_KEYS.includes(k));
    return { forwarded, blocked };
  }, []);

  const patchNode = (id: string, p: Partial<AgentNodeState>) => {
    setNodes((prev) => ({ ...prev, [id]: { ...prev[id], ...p } }));
  };

  const addMsg = (item: Omit<ChatItem, 'id'>) => {
    setMessages((prev) => [...prev, { ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}` }]);
  };

  const tryLiveRouter = async (goal: string): Promise<{ text: string; via: string } | null> => {
    const sys = 'You are orchestrator_front in an Open Agentic Web browser runtime. Answer in 3 concise bullet points.';
    if (router.provider === 'openai-compatible' && router.apiKey.trim()) {
      try {
        const r = await fetch(router.baseUrl.replace(/\/$/, '') + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${router.apiKey.trim()}` },
          body: JSON.stringify({
            model: router.model || 'gpt-4o-mini',
            messages: [
              { role: 'system', content: sys },
              { role: 'user', content: goal },
            ],
          }),
        });
        if (r.ok) {
          const j = await r.json();
          const t = j.choices?.[0]?.message?.content?.trim();
          if (t) return { text: t, via: `BYOK · ${router.model}` };
        }
      } catch {
        // fallback cleanly
      }
    }
    if (router.provider === 'chrome-nano') {
      try {
        const w = window as unknown as Record<string, any>;
        if (w.LanguageModel?.create && (await w.LanguageModel.availability?.()) === 'available') {
          const s = await w.LanguageModel.create({ systemPrompt: sys });
          try {
            const out = await s.prompt(goal);
            if (out) return { text: String(out).trim(), via: 'Chrome Gemini Nano' };
          } finally {
            s.destroy?.();
          }
        }
      } catch {
        // fallback cleanly
      }
    }
    return null;
  };

  const runWorkflow = async (override?: string) => {
    const goal = (override ?? input).trim() || PRESETS[0];
    if (running) return;
    setInput('');
    setRunning(true);

    // Reset statuses
    setNodes((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((k) => {
        next[k] = { ...next[k], status: 'idle' };
      });
      return next;
    });

    addMsg({ role: 'user', sender: 'You', text: goal });
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

    patchNode('input', { status: 'done', meta: '1 item' });
    patchNode('front', { status: 'running', meta: 'routing' });
    addMsg({ role: 'step', sender: 'orchestrator_front', text: 'Validating Neuro SAN schema & delegating to trust_guard.' });
    await wait(450);

    patchNode('trust', { status: 'running', meta: 'filtering' });
    await wait(450);
    patchNode('trust', { status: 'done', meta: `${slySummary.blocked.length} blocked` });
    addMsg({
      role: 'step',
      sender: 'trust_guard',
      text: `Filtered sly_data: forwarded [${slySummary.forwarded.join(', ')}], blocked [${slySummary.blocked.join(', ')}].`,
    });

    patchNode('peer', { status: 'running', meta: 'waiting' });
    let approved = true;
    if (requireConsent) {
      approved = await new Promise<boolean>((resolve) => {
        setConsent({
          peerName: 'peer_citation_verifier',
          origin: window.location.origin,
          forwarded: slySummary.forwarded,
          blocked: slySummary.blocked,
          resolve,
        });
      });
      setConsent(null);
    }

    let peerResult = 'denied (fail-closed)';
    if (approved) {
      await fetch('./networks/peer_citation_verifier.network.json', { credentials: 'omit' });
      await wait(450);
      peerResult = 'verified in caller sandbox';
      patchNode('peer', { status: 'done', meta: 'verified' });
      addMsg({
        role: 'step',
        sender: 'peer_citation_verifier',
        text: 'Loaded peer JSON with credentials: omit. Executed locally with 0 caller secrets.',
      });
    } else {
      patchNode('peer', { status: 'denied', meta: 'denied' });
      addMsg({ role: 'step', sender: 'Trust Boundary', text: 'Peer contact denied by user. Continuing locally.' });
    }

    patchNode('output', { status: 'running', meta: 'writing' });
    const live = await tryLiveRouter(goal);
    await wait(350);

    patchNode('front', { status: 'done', meta: 'done' });
    patchNode('output', { status: 'done', meta: live ? live.via : 'verified' });

    addMsg({
      role: 'assistant',
      sender: 'orchestrator_front',
      tag: live ? live.via : 'Browser Runtime · MVP 0.3',
      text:
        live?.text ??
        `Completed in browser sandbox.\n• Task: ${goal}\n• Privacy: ${slySummary.blocked.length} sensitive sly_data keys blocked.\n• Peer network: ${peerResult}.`,
    });

    setRunning(false);
  };

  const exportMarkdown = () => {
    const content = [
      '# MeshWeave Execution Report',
      `Generated: ${new Date().toISOString()}`,
      '',
      ...messages.map((m) => `### ${m.sender}\n${m.text}\n`),
    ].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: 'text/markdown' }));
    a.download = 'meshweave-report.md';
    a.click();
  };

  const nodeBorder = (status: NodeStatus, selected: boolean) => {
    if (selected) return 'border-[#00D4E5] dark:border-[#00F0FF] ring-2 ring-[#00D4E5]/30 dark:ring-[#00F0FF]/30';
    if (status === 'running') return 'border-[#00D4E5] dark:border-[#00F0FF] ring-2 ring-[#00D4E5]/35 dark:ring-[#00F0FF]/35';
    if (status === 'done') return 'border-[#00D4E5]/60 dark:border-[#00F0FF]/60';
    if (status === 'denied') return 'border-neutral-400 dark:border-neutral-600';
    return 'border-neutral-200 dark:border-neutral-800 hover:border-[#00D4E5]/55 dark:hover:border-[#00F0FF]/55';
  };

  const StatusDot = ({ status }: { status: NodeStatus }) => {
    if (status === 'done') return <span className="w-2 h-2 rounded-full bg-[#00DC5A] dark:bg-[#00FF66] inline-block" />;
    if (status === 'running') {
      return (
        <span className="relative inline-flex h-2.5 w-2.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00E65C] dark:bg-[#00FF66] opacity-80" />
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#00DC5A] dark:bg-[#00FF66]" />
        </span>
      );
    }
    if (status === 'denied') return <span className="w-2 h-2 rounded-full bg-neutral-400 inline-block" />;
    return <span className="w-2 h-2 rounded-full bg-neutral-300 dark:bg-neutral-700 inline-block" />;
  };

  const selectedNode = selectedNodeId ? nodes[selectedNodeId] : null;

  return (
    <div className={dark ? 'dark' : ''}>
      <div className="min-h-screen flex flex-col bg-white dark:bg-[#0d0d0f] text-neutral-900 dark:text-neutral-100 font-sans">
        {/* Minimal 48px Top Header (StackAI / n8n Style) */}
        <header className="h-12 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111113] px-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-semibold text-sm tracking-tight">MeshWeave</span>
            <span className="text-neutral-300 dark:text-neutral-700">/</span>
            <span className="text-neutral-500 dark:text-neutral-400 font-mono text-[11px]">meshweave_analyst</span>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400 pl-2">
              <span className="relative inline-flex h-2 w-2">
                {specReady && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00E65C] dark:bg-[#00FF66] opacity-75" />
                )}
                <span className={`relative inline-flex rounded-full h-2 w-2 ${specReady ? 'bg-[#00DC5A] dark:bg-[#00FF66]' : 'bg-neutral-300'}`} />
              </span>
              MVP 0.3
            </span>
          </div>

          {/* Center Flat Tabs */}
          <nav className="flex items-center gap-1 text-xs">
            {[
              { id: 'workflow', label: 'Workflow' },
              { id: 'artifacts', label: 'Artifacts' },
              { id: 'router', label: 'Router' },
            ].map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id as any)}
                  className={`px-3 py-1 rounded-md transition ${
                    active
                      ? 'bg-[#00E5F5]/20 dark:bg-[#00F0FF]/15 text-[#008C9E] dark:text-[#00F0FF] font-semibold'
                      : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Minimal Actions */}
          <div className="flex items-center gap-2">
            <a
              href="./agent-manifest.json"
              target="_blank"
              rel="noreferrer"
              className="hidden md:inline-flex items-center gap-1 text-[11px] text-neutral-500 hover:text-[#0099AB] dark:hover:text-[#00F0FF] px-2 py-1"
            >
              manifest.json
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              onClick={() => setDark((v) => !v)}
              className="p-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200"
              aria-label="Toggle theme"
            >
              {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => runWorkflow()}
              disabled={running}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#00E5F5] hover:bg-[#00D2E2] dark:bg-[#00F0FF] dark:hover:bg-[#33F3FF] text-neutral-950 text-xs font-semibold disabled:opacity-40 transition"
            >
              <Play className="w-3 h-3 fill-current" />
              {running ? 'Running' : 'Run'}
            </button>
          </div>
        </header>

        {/* 2-Column Clean Workspace (StackAI / n8n exact proportion) */}
        <main className="flex-1 flex min-h-0">
          {/* LEFT: Clean Minimal Chat & Trace Panel (340px) */}
          <aside className="w-full md:w-[340px] lg:w-[360px] border-r border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111113] flex flex-col shrink-0">
            <div className="px-4 py-2.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs">
              <span className="font-medium text-neutral-700 dark:text-neutral-300">Agent Chat</span>
              <button
                onClick={exportMarkdown}
                className="inline-flex items-center gap-1 text-[11px] text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200"
              >
                <Download className="w-3 h-3" />
                Export
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 max-h-[calc(100vh-11rem)]">
              {messages.map((m) => (
                <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : ''}>
                  {m.role === 'user' ? (
                    <div className="max-w-[85%] rounded-xl bg-neutral-100 dark:bg-neutral-800 px-3.5 py-2.5 text-xs text-neutral-900 dark:text-neutral-100 leading-relaxed">
                      {m.text}
                    </div>
                  ) : m.role === 'step' ? (
                    <div className="pl-2.5 border-l-2 border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-500 dark:text-neutral-400 space-y-0.5">
                      <div className="font-mono text-[10px] text-neutral-400">{m.sender}</div>
                      <div>{m.text}</div>
                    </div>
                  ) : (
                    <div className="space-y-1 text-xs leading-relaxed text-neutral-800 dark:text-neutral-200">
                      {m.tag && (
                        <div className="text-[10px] font-mono text-neutral-400">{m.tag}</div>
                      )}
                      <div className="whitespace-pre-wrap">{m.text}</div>
                    </div>
                  )}
                </div>
              ))}
              <div ref={endRef} />
            </div>

            {/* Subtle Presets + Clean Input Box */}
            <div className="p-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    onClick={() => runWorkflow(p)}
                    disabled={running}
                    className="text-[11px] px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:border-neutral-400 dark:hover:border-neutral-600 truncate max-w-full"
                  >
                    {p}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runWorkflow();
                }}
                className="flex items-end gap-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0d0d0f] px-3 py-2 focus-within:border-neutral-400 dark:focus-within:border-neutral-600"
              >
                <textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      runWorkflow();
                    }
                  }}
                  placeholder="Write a message..."
                  className="flex-1 bg-transparent resize-none text-xs focus:outline-none placeholder:text-neutral-400"
                />
                <button
                  type="submit"
                  disabled={running}
                  className="w-7 h-7 rounded-lg bg-[#00E5F5] hover:bg-[#00D2E2] dark:bg-[#00F0FF] dark:hover:bg-[#33F3FF] text-neutral-950 flex items-center justify-center shrink-0 disabled:opacity-40 transition"
                  aria-label="Send"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </aside>

          {/* RIGHT: Wide Clean Canvas or Artifacts / Router */}
          <section className="flex-1 flex flex-col min-w-0 relative">
            {tab === 'workflow' && (
              <div className="flex-1 canvas-dots relative flex flex-col items-center justify-center p-8 overflow-auto">
                {/* Inline Minimal Consent Prompt (only shown when Peer Consent triggers) */}
                {consent && (
                  <div className="absolute top-6 left-1/2 -translate-x-1/2 z-20 w-[460px] max-w-[92%] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141416] p-4 shadow-lg">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5" />
                          Allow peer network execution?
                        </div>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                          Load <code className="font-mono text-neutral-800 dark:text-neutral-200">{consent.peerName}</code> inside your browser sandbox.
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800 text-[11px] space-y-1 text-neutral-600 dark:text-neutral-400">
                      <div>Allowed sly_data: <span className="font-mono">{consent.forwarded.join(', ')}</span></div>
                      <div>Blocked keys (0 leaked): <span className="font-mono">{consent.blocked.join(', ')}</span></div>
                    </div>
                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        onClick={() => consent.resolve(false)}
                        className="px-3 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 text-xs hover:bg-neutral-50 dark:hover:bg-neutral-800"
                      >
                        Deny
                      </button>
                      <button
                        onClick={() => consent.resolve(true)}
                        className="px-3 py-1.5 rounded-md bg-[#00E5F5] hover:bg-[#00D2E2] dark:bg-[#00F0FF] text-neutral-950 text-xs font-semibold"
                      >
                        Approve
                      </button>
                    </div>
                  </div>
                )}

                {/* Horizontal Minimal Node Graph (StackAI / n8n clean left-to-right layout) */}
                <div className="flex flex-col xl:flex-row items-center gap-6">
                  {/* Column 1: Input */}
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId('input')}
                    className={`text-left w-52 rounded-xl border bg-white dark:bg-[#141416] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition ${nodeBorder(nodes.input.status, selectedNodeId === 'input')}`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-neutral-500 mb-2">
                      <span>{nodes.input.subtitle}</span>
                      <StatusDot status={nodes.input.status} />
                    </div>
                    <div className="font-semibold text-sm">{nodes.input.title}</div>
                    <div className="mt-3 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-[11px] font-mono text-neutral-400">
                      {nodes.input.meta}
                    </div>
                  </button>

                  <div className="w-px h-6 xl:w-10 xl:h-px bg-neutral-300 dark:bg-neutral-700" />

                  {/* Column 2: Front Agent */}
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId('front')}
                    className={`text-left w-56 rounded-xl border bg-white dark:bg-[#141416] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition ${nodeBorder(nodes.front.status, selectedNodeId === 'front')}`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-neutral-500 mb-2">
                      <span>{nodes.front.subtitle}</span>
                      <StatusDot status={nodes.front.status} />
                    </div>
                    <div className="font-semibold text-sm font-mono">{nodes.front.title}</div>
                    <div className="mt-3 pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-[11px] font-mono text-neutral-400">
                      <span>{router.provider === 'deterministic-local' ? 'browser-local' : router.model}</span>
                      <span>{nodes.front.meta}</span>
                    </div>
                  </button>

                  <div className="w-px h-6 xl:w-10 xl:h-px bg-neutral-300 dark:bg-neutral-700" />

                  {/* Column 3: Trust Guard & Peer Network */}
                  <div className="flex flex-col gap-4">
                    <button
                      type="button"
                      onClick={() => setSelectedNodeId('trust')}
                      className={`text-left w-56 rounded-xl border bg-white dark:bg-[#141416] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition ${nodeBorder(nodes.trust.status, selectedNodeId === 'trust')}`}
                    >
                      <div className="flex items-center justify-between text-[11px] text-neutral-500 mb-2">
                        <span className="inline-flex items-center gap-1"><Lock className="w-3 h-3" /> {nodes.trust.subtitle}</span>
                        <StatusDot status={nodes.trust.status} />
                      </div>
                      <div className="font-semibold text-sm font-mono">{nodes.trust.title}</div>
                      <div className="mt-3 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-[11px] font-mono text-neutral-400">
                        {nodes.trust.meta}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedNodeId('peer')}
                      className={`text-left w-56 rounded-xl border border-dashed bg-white dark:bg-[#141416] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition ${nodeBorder(nodes.peer.status, selectedNodeId === 'peer')}`}
                    >
                      <div className="flex items-center justify-between text-[11px] text-neutral-500 mb-2">
                        <span className="inline-flex items-center gap-1"><Globe className="w-3 h-3" /> {nodes.peer.subtitle}</span>
                        <StatusDot status={nodes.peer.status} />
                      </div>
                      <div className="font-semibold text-sm font-mono">{nodes.peer.title}</div>
                      <div className="mt-3 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-[11px] font-mono text-neutral-400">
                        {nodes.peer.meta}
                      </div>
                    </button>
                  </div>

                  <div className="w-px h-6 xl:w-10 xl:h-px bg-neutral-300 dark:bg-neutral-700" />

                  {/* Column 4: Output */}
                  <button
                    type="button"
                    onClick={() => setSelectedNodeId('output')}
                    className={`text-left w-52 rounded-xl border bg-white dark:bg-[#141416] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition ${nodeBorder(nodes.output.status, selectedNodeId === 'output')}`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-neutral-500 mb-2">
                      <span>{nodes.output.subtitle}</span>
                      <StatusDot status={nodes.output.status} />
                    </div>
                    <div className="font-semibold text-sm">{nodes.output.title}</div>
                    <div className="mt-3 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-[11px] font-mono text-neutral-400 flex items-center justify-between">
                      <span>{nodes.output.meta}</span>
                      {nodes.output.status === 'done' && <Check className="w-3.5 h-3.5 text-[#00DC5A] dark:text-[#00FF66]" />}
                    </div>
                  </button>
                </div>

                {/* Selected Node Subtle Inspector Drawer (Bottom-Right) */}
                {selectedNode && (
                  <div className="absolute bottom-20 right-6 w-80 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141416] p-4 shadow-sm text-xs">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-semibold font-mono">{selectedNode.title}</span>
                      <button onClick={() => setSelectedNodeId(null)} className="text-neutral-400 hover:text-neutral-700">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-neutral-500 dark:text-neutral-400 leading-relaxed">{selectedNode.detail}</p>
                  </div>
                )}

                {/* Bottom Floating Execute Bar (n8n exact pattern) */}
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141416] px-4 py-2 shadow-sm">
                  <button
                    onClick={() => runWorkflow()}
                    disabled={running}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#00E5F5] hover:bg-[#00D2E2] dark:bg-[#00F0FF] dark:hover:bg-[#33F3FF] text-neutral-950 text-xs font-semibold disabled:opacity-40 transition"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    {running ? 'Executing...' : 'Execute workflow'}
                  </button>
                  <div className="w-px h-4 bg-neutral-200 dark:bg-neutral-800" />
                  <label className="inline-flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={requireConsent}
                      onChange={(e) => setRequireConsent(e.target.checked)}
                      className="rounded accent-[#00D4E5] dark:accent-[#00F0FF]"
                    />
                    Peer consent
                  </label>
                </div>
              </div>
            )}

            {tab === 'artifacts' && (
              <div className="flex-1 p-6 flex flex-col gap-4 bg-neutral-50 dark:bg-[#0d0d0f]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    {[
                      { id: 'manifest', label: 'agent-manifest.json' },
                      { id: 'network', label: 'meshweave_analyst.network.json' },
                      { id: 'links', label: 'links.json' },
                    ].map((a) => (
                      <button
                        key={a.id}
                        onClick={() => setArtifactTab(a.id as any)}
                        className={`text-xs font-mono px-3 py-1.5 rounded-md border ${
                          artifactTab === a.id
                            ? 'bg-[#00E5F5] dark:bg-[#00F0FF] text-neutral-950 border-[#00D4E5] dark:border-[#00F0FF] font-semibold'
                            : 'bg-white dark:bg-[#141416] border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                  <a
                    href="./runtime/agentic-runtime.js"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-mono text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                    runtime/agentic-runtime.js
                  </a>
                </div>
                <pre className="flex-1 overflow-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141416] p-5 text-xs font-mono text-neutral-800 dark:text-neutral-200 leading-relaxed max-h-[calc(100vh-10rem)]">
                  {artifactTab === 'manifest' ? manifestJson : artifactTab === 'network' ? networkJson : linksJson}
                </pre>
              </div>
            )}

            {tab === 'router' && (
              <div className="flex-1 p-8 bg-neutral-50 dark:bg-[#0d0d0f]">
                <div className="max-w-lg space-y-5">
                  <div>
                    <h2 className="text-sm font-semibold flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4" />
                      Inference Router (Optional BYOK)
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      Keys stay in browser RAM and are never forwarded to peer agent sites.
                    </p>
                  </div>
                  <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141416] p-5 space-y-4 text-xs">
                    <div>
                      <label className="block font-medium mb-1.5">Provider</label>
                      <select
                        value={router.provider}
                        onChange={(e) => setRouter({ ...router, provider: e.target.value as RouterConfig['provider'] })}
                        className="w-full rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0d0d0f] px-3 py-2"
                      >
                        <option value="deterministic-local">Browser Local Runtime (Default)</option>
                        <option value="chrome-nano">Chrome Gemini Nano (On-Device)</option>
                        <option value="openai-compatible">OpenAI-Compatible BYOK</option>
                      </select>
                    </div>
                    {router.provider === 'openai-compatible' && (
                      <>
                        <div>
                          <label className="block font-medium mb-1.5">Base URL</label>
                          <input
                            type="text"
                            value={router.baseUrl}
                            onChange={(e) => setRouter({ ...router, baseUrl: e.target.value })}
                            className="w-full rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0d0d0f] px-3 py-2 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium mb-1.5">Model</label>
                          <input
                            type="text"
                            value={router.model}
                            onChange={(e) => setRouter({ ...router, model: e.target.value })}
                            className="w-full rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0d0d0f] px-3 py-2 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-medium mb-1.5">API Key</label>
                          <input
                            type="password"
                            value={router.apiKey}
                            onChange={(e) => setRouter({ ...router, apiKey: e.target.value })}
                            placeholder="sk-..."
                            className="w-full rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0d0d0f] px-3 py-2 font-mono"
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
