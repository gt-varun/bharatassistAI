import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiClient } from '../api/client';

/**
 * Translating text that only exists at runtime.
 *
 * The interface is translated ahead of time in the locale files, and scheme
 * records carry stored translations produced by `pnpm translate:schemes`.
 * Neither covers a record added since the last translation run — and the
 * result is a citizen reading in Tamil who hits an English paragraph in the
 * middle of the one page they came for.
 *
 * This asks the API to translate those leftovers on demand. Three things
 * keep it honest:
 *
 *   • When the reader is using English, no translation request is needed.
 *   • Results are cached for the session, so a list of scheme cards costs
 *     one request rather than one per card per render.
 *   • If the server has no translation provider (a normal, supported
 *     deployment state) it answers 503 and this returns the English it was
 *     given. A missing translation must degrade to readable English, never
 *     to a blank space.
 */

/** `lang␟text` → translated. Module-level so it survives remounts. */
const cache = new Map<string, string>();
const pending = new Map<string, Promise<string>>();
const queued = new Map<
  string,
  { language: string; source: string; context?: string; resolve: (text: string) => void }
>();
let flushTimer: ReturnType<typeof setTimeout> | undefined;

const cacheKey = (lang: string, text: string) => `${lang}␟text:${text}`;

function queueTranslation(language: string, source: string, context?: string): Promise<string> {
  const key = cacheKey(language, source);
  const cached = cache.get(key);
  if (cached) return Promise.resolve(cached);

  const existing = pending.get(key);
  if (existing) return existing;

  const promise = new Promise<string>((resolve) => {
    queued.set(key, { language, source, context, resolve });
  });
  pending.set(key, promise);

  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = undefined;
      void flushTranslations();
    }, 40);
  }

  return promise;
}

async function flushTranslations(): Promise<void> {
  const batch = [...queued.entries()];
  queued.clear();

  const byLanguage = new Map<string, typeof batch>();
  for (const item of batch) {
    const language = item[1].language;
    const group = byLanguage.get(language) ?? [];
    group.push(item);
    byLanguage.set(language, group);
  }

  await Promise.all(
    [...byLanguage.entries()].flatMap(([targetLang, items]) => {
      const chunks: typeof batch[] = [];
      for (let index = 0; index < items.length; index += 50) {
        chunks.push(items.slice(index, index + 50));
      }

      return chunks.map(async (chunk) => {
        const texts = chunk.map(([, item]) => item.source);
        try {
          const response = await apiClient.post('/translate', {
            texts,
            targetLang,
            context: chunk[0]?.[1].context
          });
          const results: string[] = response.data?.data?.translations ?? [];
          chunk.forEach(([key, item], index) => {
            const translated = results[index];
            // The server returns source English for failed or rejected
            // translations. Do not cache that fallback; a later visit may
            // have a working provider available.
            if (translated && translated !== item.source) cache.set(key, translated);
            item.resolve(translated || item.source);
            pending.delete(key);
          });
        } catch {
          chunk.forEach(([key, item]) => {
            item.resolve(item.source);
            pending.delete(key);
          });
        }
      });
    })
  );
}

interface Options {
  /** Where the text appears — providers use it to pick register. */
  context?: string;
  /** Skip the request entirely (e.g. while the source is still loading). */
  enabled?: boolean;
}

export function useLiveTranslation(sources: string[], { context, enabled = true }: Options = {}) {
  const { i18n } = useTranslation();
  const language = i18n.language || 'en';

  // Stable identity for the dependency list; the array itself is usually a
  // fresh literal on every render.
  const signature = useMemo(() => sources.join('␞'), [sources]);

  const resolve = (list: string[]) =>
    list.map((text) => (text ? (cache.get(cacheKey(language, text)) ?? text) : text));

  const [prevSignature, setPrevSignature] = useState(signature);
  const [translated, setTranslated] = useState<string[]>(() => resolve(sources));
  const [isTranslating, setIsTranslating] = useState(false);
  const [isMachineTranslated, setIsMachineTranslated] = useState(false);
  const mounted = useRef(true);

  if (prevSignature !== signature) {
    setPrevSignature(signature);
    setTranslated(resolve(sources));
    setIsMachineTranslated(false);
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const list = signature ? signature.split('␞') : [];

    if (!enabled || language === 'en' || list.length === 0) {
      setTranslated(list);
      setIsMachineTranslated(false);
      return;
    }

    // Show whatever is cached immediately — usually everything, after the
    // first visit to a page.
    setTranslated(resolve(list));
    setIsMachineTranslated(list.some((source, index) => source && resolve(list)[index] !== source));

    const missing = [...new Set(list.filter((text) => text && !cache.has(cacheKey(language, text))))];
    if (missing.length === 0) return;

    let cancelled = false;
    setIsTranslating(true);

    Promise.all(missing.map((source) => queueTranslation(language, source, context)))
      .then(() => {
        if (!cancelled && mounted.current) {
          const resolved = resolve(list);
          setTranslated(resolved);
          setIsMachineTranslated(list.some((source, index) => source && resolved[index] !== source));
        }
      })
      .finally(() => {
        if (!cancelled && mounted.current) setIsTranslating(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, language, context, enabled]);

  return { texts: translated, isTranslating, isMachineTranslated };
}

/** Single-string convenience over the same cache and request batching. */
export function useLiveText(source: string, options?: Options): string {
  const list = useMemo(() => (source ? [source] : []), [source]);
  const { texts } = useLiveTranslation(list, options);
  return texts[0] ?? source;
}
