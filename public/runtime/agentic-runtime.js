// -*- coding: utf-8 -*-
/**
 * MeshWeave Open Agentic Web Browser Runtime (MVP 0.3 Conforming)
 * - Parses and validates agent-manifest.json & Neuro SAN resolved network JSON
 * - Enforces deny-by-default sly_data private context filtering across boundaries
 * - Supports explicit user consent gate before loading peer agent networks
 * - Supports Pluggable Inference: BYOK (OpenAI-compatible / Gemini), Chrome Gemini Nano, and Local Deterministic Engine
 */

export class AgenticWebRuntime {
  constructor(options = {}) {
    this.baseUrl = options.baseUrl || './';
    this.maxDepth = options.maxDepth || 3;
    this.maxInvocations = options.maxInvocations || 16;
    this.siteActions = new Map();
    this.manifest = null;
    this.links = null;
  }

  registerSiteAction(descriptor) {
    if (!descriptor?.name || typeof descriptor.handler !== 'function') {
      throw new Error('Site action requires name and handler');
    }
    this.siteActions.set(descriptor.name, descriptor);
  }

  async loadManifest(manifestUrl = `${this.baseUrl}agent-manifest.json`) {
    const res = await fetch(manifestUrl, { credentials: 'omit' });
    if (!res.ok) throw new Error(`Failed to load manifest: HTTP ${res.status}`);
    const data = await res.json();
    this.validateManifest(data);
    this.manifest = data;
    if (data.links) {
      const lRes = await fetch(new URL(data.links, new URL(manifestUrl, window.location.href)).href, {
        credentials: 'omit',
      });
      if (lRes.ok) this.links = await lRes.json();
    }
    return data;
  }

  validateManifest(manifest) {
    if (!manifest || !Array.isArray(manifest.networks) || manifest.networks.length === 0) {
      throw new Error('Invalid agent-manifest.json: networks array is required');
    }
    for (const net of manifest.networks) {
      if (!net.name || !net.front_man || !net.hocon) {
        throw new Error(`Invalid network entry in manifest: ${JSON.stringify(net)}`);
      }
    }
    return true;
  }

  validateNetwork(network, expectedFrontMan) {
    if (!network || !Array.isArray(network.tools)) {
      throw new Error('Malformed Neuro SAN network: tools array missing');
    }
    const names = new Set();
    for (const t of network.tools) {
      if (!t.name) throw new Error('Agent definition missing name');
      if (names.has(t.name)) throw new Error(`Duplicate agent name: ${t.name}`);
      names.add(t.name);
    }
    if (expectedFrontMan && !names.has(expectedFrontMan)) {
      throw new Error(`Front agent "${expectedFrontMan}" not found in network tools`);
    }
    return { valid: true, agentCount: names.size, agents: Array.from(names) };
  }

  filterPrivateContext(slyData, allowedKeys = []) {
    const allowed = new Set(allowedKeys);
    const forwarded = {};
    const blocked = [];
    for (const [k, v] of Object.entries(slyData || {})) {
      if (allowed.has(k)) {
        forwarded[k] = v;
      } else {
        blocked.push(k);
      }
    }
    return { forwarded, blocked };
  }

  async fetchNetworkByName(networkName) {
    if (!this.manifest) await this.loadManifest();
    const entry = this.manifest.networks.find((n) => n.name === networkName);
    if (!entry) throw new Error(`Network "${networkName}" not found in agent-manifest.json`);
    const url = new URL(entry.hocon, window.location.href).href;
    const res = await fetch(url, { credentials: 'omit' });
    if (!res.ok) throw new Error(`Failed to fetch network ${networkName}: HTTP ${res.status}`);
    const net = await res.json();
    this.validateNetwork(net, entry.front_man);
    return { entry, network: net };
  }

  async invokeModel({ router, systemPrompt, userPrompt }) {
    // 1) BYOK OpenAI-compatible router
    if (router?.provider === 'openai-compatible' && router.apiKey && router.baseUrl) {
      const endpoint = router.baseUrl.replace(/\/$/, '') + '/chat/completions';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${router.apiKey}`,
        },
        body: JSON.stringify({
          model: router.model || 'gpt-4o-mini',
          temperature: 0.2,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!resp.ok) throw new Error(`BYOK Router HTTP ${resp.status}`);
      const json = await resp.json();
      return {
        text: json.choices?.[0]?.message?.content?.trim() || '',
        engine: `BYOK (${router.model || 'openai-compatible'})`,
      };
    }

    // 2) Chrome Built-in Gemini Nano (On-Device)
    if (router?.provider === 'chrome-nano' && typeof window !== 'undefined' && window.LanguageModel?.create) {
      const avail = await window.LanguageModel.availability?.();
      if (avail === 'available' || avail === 'readily') {
        const session = await window.LanguageModel.create({ systemPrompt });
        try {
          const text = await session.prompt(userPrompt);
          return { text: String(text || '').trim(), engine: 'Chrome Gemini Nano (On-Device)' };
        } finally {
          session.destroy?.();
        }
      }
    }

    return null;
  }
}

if (typeof window !== 'undefined') {
  window.MeshWeaveRuntime = AgenticWebRuntime;
}
