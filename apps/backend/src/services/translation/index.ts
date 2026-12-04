import { logger } from '../../utils/logger.js';
import { placeholdersIntact, PROTECTED_TERMS } from './glossary.js';
import { BhashiniTranslationProvider } from './providers/bhashini.js';
import { GeminiTranslationProvider } from './providers/gemini.js';
import { GroqTranslationProvider } from './providers/groq.js';
import { IndicTransTranslationProvider } from './providers/indictrans.js';
import { OllamaTranslationProvider } from './providers/ollama.js';
import {
  TranslationError,
  TranslationProvider,
  TranslationRequest,
  TranslationResult
} from './types.js';

export * from './types.js';
export * from './glossary.js';

const PROVIDERS: Record<string, () => TranslationProvider> = {
  bhashini: () => new BhashiniTranslationProvider(),
  gemini: () => new GeminiTranslationProvider(),
  groq: () => new GroqTranslationProvider(),
  indictrans: () => new IndicTransTranslationProvider(),
  ollama: () => new OllamaTranslationProvider()
};

/**
 * Preference order when TRANSLATION_PROVIDER is not set. Local Ollama is
 * preferred when configured, followed by Bhashini, Groq, Gemini, then the
 * self-hosted IndicTrans2 provider.
 */
const FALLBACK_ORDER = ['ollama', 'bhashini', 'groq', 'gemini', 'indictrans'];

export function resolveProvider(preferred?: string): TranslationProvider | null {
  const requested = preferred || process.env.TRANSLATION_PROVIDER;

  if (requested) {
    const factory = PROVIDERS[requested];
    if (!factory) throw new TranslationError(`Unknown provider "${requested}"`, 'resolver');
    const provider = factory();
    return provider.isConfigured() ? provider : null;
  }

  for (const name of FALLBACK_ORDER) {
    const provider = PROVIDERS[name]();
    if (provider.isConfigured()) return provider;
  }
  return null;
}

export interface TranslateManyOptions {
  targetLang: string;
  /** Sent with each string so the provider can judge register. */
  context?: string;
  /** Strings per provider call. Free tiers dislike very large prompts. */
  batchSize?: number;
  provider?: TranslationProvider;
  /** Called after each batch — the CLI uses it to draw progress. */
  onProgress?: (done: number, total: number) => void;
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function protectRuntimePlaceholders(requests: TranslationRequest[]): {
  requests: TranslationRequest[];
  restore: ((text: string) => string)[];
} {
  const restore: ((text: string) => string)[] = [];
  const protectedRequests = requests.map((request) => {
    const replacements: string[] = [];
    const protectedText = request.text.replace(/\{\{[a-zA-Z0-9_]+\}\}/g, (placeholder) => {
      const token = `__BA_PH_${replacements.length}__`;
      replacements.push(placeholder);
      return token;
    });
    const protectedTerms = [...PROTECTED_TERMS].sort((a, b) => b.length - a.length);
    const termPattern = new RegExp(
      `(?<![\\p{L}\\p{N}])(${protectedTerms.map(escapeRegExp).join('|')})(?![\\p{L}\\p{N}])`,
      'giu'
    );
    const text = protectedText.replace(termPattern, (term) => {
      const token = `__BA_PH_${replacements.length}__`;
      replacements.push(term);
      return token;
    });
    restore.push((translated) =>
      // Small local models sometimes echo the placeholder example from the
      // system prompt even when the source had no interpolation token. Never
      // leak an implementation marker into a citizen-facing translation.
      translated.replace(/__BA_PH_(\d+)__/g, (_token, index: string) => replacements[Number(index)] ?? '')
    );
    return { ...request, text };
  });
  return { requests: protectedRequests, restore };
}

/**
 * Retry a placeholder-bearing string by translating only its literal text
 * fragments. Some small local models still drop opaque tokens in a batch;
 * fragment translation keeps runtime interpolation exact in those cases.
 */
async function translatePlaceholderFragments(
  source: string,
  targetLang: string,
  context: string | undefined,
  provider: TranslationProvider
): Promise<string> {
  const parts = source.split(/(\{\{[a-zA-Z0-9_]+\}\})/g);
  const literalParts: Array<{ index: number; left: string; core: string; right: string }> = [];
  parts.forEach((part, index) => {
    if (/^\{\{[a-zA-Z0-9_]+\}\}$/.test(part) || !part.trim()) return;
    const leading = part.match(/^\s*/)?.[0] ?? '';
    const trailing = part.match(/\s*$/)?.[0] ?? '';
    const core = part.slice(leading.length, part.length - trailing.length || undefined);
    if (core) literalParts.push({ index, left: leading, core, right: trailing });
  });
  if (literalParts.length === 0) return source;

  const requests = literalParts.map(({ core }) => ({ text: core, targetLang, context }));
  const translated = provider.translateBatch
    ? await provider.translateBatch(requests)
    : await Promise.all(requests.map((request) => provider.translate(request)));
  if (translated.length !== requests.length || translated.some((text) => !text?.trim())) return '';

  literalParts.forEach(({ index, left, right }, i) => {
    parts[index] = `${left}${translated[i].trim()}${right}`;
  });
  return parts.join('');
}

/**
 * Translates a list of English strings, preserving order.
 *
 * A string whose placeholders do not survive is returned as an empty result
 * rather than a broken one: a missing translation falls back to English at
 * render time, whereas `{{count}}` lost in translation is a defect on screen.
 */
export async function translateMany(
  texts: string[],
  options: TranslateManyOptions
): Promise<TranslationResult[]> {
  const provider = options.provider ?? resolveProvider();
  if (!provider) {
    throw new TranslationError(
      'No translation provider is configured. Set TRANSLATION_PROVIDER and its credentials ' +
        '(BHASHINI_USER_ID/BHASHINI_API_KEY, GEMINI_API_KEY, or INDICTRANS_URL).',
      'resolver'
    );
  }

  const batchSize = options.batchSize ?? 25;
  const results: TranslationResult[] = [];

  for (let i = 0; i < texts.length; i += batchSize) {
    const slice = texts.slice(i, i + batchSize);
    const requests: TranslationRequest[] = slice.map((text) => ({
      text,
      targetLang: options.targetLang,
      context: options.context
    }));

    // Models are more likely to preserve a compact opaque token than braces
    // such as {{scheme}}. Restore exact app placeholders before validation
    // and before the caller writes a locale or renders a result.
    const protectedBatch = protectRuntimePlaceholders(requests);
    const translated = provider.translateBatch
      ? await provider.translateBatch(protectedBatch.requests)
      : await Promise.all(protectedBatch.requests.map((r) => provider.translate(r)));

    for (const [j, source] of slice.entries()) {
      let candidate = protectedBatch.restore[j]((translated[j] ?? '').trim());
      let usable = candidate.length > 0 && placeholdersIntact(source, candidate);

      if (!usable && /\{\{[a-zA-Z0-9_]+\}\}/.test(source)) {
        try {
          candidate = await translatePlaceholderFragments(source, options.targetLang, options.context, provider);
          usable = candidate.length > 0 && placeholdersIntact(source, candidate);
        } catch (error) {
          logger.warn({ lang: options.targetLang, err: error }, 'Placeholder fragment translation retry failed');
        }
      }

      if (candidate && !usable) {
        logger.warn(
          { lang: options.targetLang, source },
          'Discarded a translation that lost its placeholders'
        );
      }

      results.push({
        text: usable ? candidate : '',
        provider: provider.name,
        // Machine output is never verified. A human marks it so, in the
        // provenance file, after reading it.
        verified: false
      });
    }

    options.onProgress?.(Math.min(i + batchSize, texts.length), texts.length);
  }

  return results;
}
