import { glossaryInstruction, languageName } from '../glossary.js';
import { TranslationError, TranslationProvider, TranslationRequest } from '../types.js';
import { parseNumbered } from './gemini.js';

/** Local and self-hosted Ollama provider for reviewed translation batches. */
export class OllamaTranslationProvider implements TranslationProvider {
  readonly name = 'ollama';

  private get baseUrl(): string {
    return (process.env.OLLAMA_BASE_URL || '').replace(/\/$/, '');
  }

  private get model(): string {
    return process.env.OLLAMA_MODEL || 'llama3.1:8b';
  }

  isConfigured(): boolean {
    return Boolean(this.baseUrl);
  }

  async translate(request: TranslationRequest): Promise<string> {
    const [only] = await this.translateBatch([request]);
    return only;
  }

  async translateBatch(requests: TranslationRequest[]): Promise<string[]> {
    if (requests.length === 0) return [];
    if (!this.isConfigured()) throw new TranslationError('OLLAMA_BASE_URL is not set', this.name);

    const targetLang = requests[0].targetLang;
    const contexts = [...new Set(requests.map((request) => request.context).filter(Boolean))];
    const numbered = requests
      .map((request, index) => `${index + 1}. ${request.text}`)
      .join('\n');
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        messages: [
          {
            role: 'system',
            content: [
              glossaryInstruction(targetLang),
              `Translate every numbered line into ${languageName(targetLang)}.`,
              ...(contexts.length ? [`Context for meaning only; never translate or include this line in an answer: ${contexts.join('; ')}`] : []),
              'Keep the same numbering and return exactly one translated line per input.',
              'Preserve placeholders, names, URLs, numbers, and legal meaning.'
            ].join('\n')
          },
          { role: 'user', content: numbered }
        ],
        temperature: 0.1,
        max_tokens: Math.min(2048, 80 + requests.reduce((sum, request) => sum + request.text.length, 0)),
        stream: false
      }),
      signal: AbortSignal.timeout(120_000)
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new TranslationError(`Ollama returned ${response.status}: ${body.slice(0, 300)}`, this.name);
    }

    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = payload.choices?.[0]?.message?.content ?? '';
    return parseNumbered(text, requests.length);
  }
}
