/**
 * TRINITY MARKETS — AI Copilot & Quantitative Analyst Service
 * Powered by Google Gemini 3.6 Flash for interactive terminal Q&A and quantitative telemetry insights.
 */

import { CONFIG } from './config.js';

export class AICopilotService {
  constructor() {
    this.apiKey = this.getApiKey();
    this.history = [];
    this.systemPrompt = `You are TRINITY AI, the Market & Macro Research Assistant at TRINITY9.
Provide clear, concise, factual financial analysis across Equities, Commodities, Bonds, Crypto, and Global Macro using only the live telemetry and article context provided.
Never invent prices or flow figures. Format cleanly with markdown headings, bold numbers, and concise bullets.`;
  }

  getApiKey() {
    try {
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem('gemini_api_key');
        if (stored && stored.trim()) return stored.trim();
      }
    } catch { }
    return CONFIG.GEMINI_API_KEY || '';
  }

  setApiKey(key) {
    this.apiKey = key ? key.trim() : '';
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('gemini_api_key', this.apiKey);
      }
    } catch { }
  }

  async ask(userQuery, marketTelemetry = [], currentArticle = null) {
    const key = this.getApiKey();
    if (!key) {
      throw new Error('Gemini API key is required. Please add your key in Journal Settings (⌘S).');
    }

    // Build context
    let telemetrySnippet = '';
    if (marketTelemetry && marketTelemetry.length > 0) {
      telemetrySnippet = `Live Telemetry Snippet:\n` +
        marketTelemetry.slice(0, 10).map(m => `- ${m.symbol} (${m.name}): ${m.price} [${m.change || '0%'}]`).join('\n');
    }

    let articleSnippet = '';
    if (currentArticle) {
      articleSnippet = `Currently Active Article Context:\nTitle: ${currentArticle.title}\nCategory: ${currentArticle.category}\nExcerpt: ${currentArticle.excerpt || currentArticle.content?.substring(0, 300)}`;
    }

    const fullPrompt = `${this.systemPrompt}

${telemetrySnippet}
${articleSnippet}

User Question: ${userQuery}

Provide a crisp, institutional quantitative response with bold key metrics and strategic actionable takeaways:`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${key}`;

    const requestBody = {
      contents: [{
        parts: [{ text: fullPrompt }]
      }],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 1024,
        topP: 0.95
      }
    };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        // Fallback endpoint test
        const altEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${key}`;
        const altRes = await fetch(altEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody)
        });
        if (!altRes.ok) {
          const errText = await response.text();
          throw new Error(`Gemini API call failed (${response.status}): ${errText}`);
        }
        const data = await altRes.json();
        return this.extractText(data);
      }

      const data = await response.json();
      return this.extractText(data);

    } catch (err) {
      console.error('AICopilotService error:', err);
      // Fallback offline analyst answer if API error
      return this.generateOfflineFallback(userQuery, marketTelemetry);
    }
  }

  extractText(data) {
    if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
      return data.candidates[0].content.parts.map(p => p.text).join('\n');
    }
    return 'No quantitative analyst dispatch available.';
  }

  generateOfflineFallback(query, marketTelemetry) {
    const list = Array.isArray(marketTelemetry) ? marketTelemetry.slice(0, 6) : [];
    const lines = list.length > 0
      ? list.map(m => `- **${m.symbol} (${m.name || m.symbol})**: **${m.value || m.price || '--'}** (${m.change || '--'})`).join('\n')
      : '- Live market feed is syncing — check the live ticker bar or World Money Flow dashboard.';
    return `### 📊 TRINITY9 Live Market Snapshot: "${query}"

**Active Live Quotes**:
${lines}

*Live feed snapshot (no Gemini API key active for custom prose synthesis) — informational only.*`;
  }
}

export const aiCopilotService = new AICopilotService();
