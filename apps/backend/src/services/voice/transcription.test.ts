import { afterEach, describe, expect, it, vi } from 'vitest';
import { transcribeAudio } from './transcription.js';

describe('voice transcription language handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('leaves the language unset so Whisper can detect it for initial language selection', async () => {
    vi.stubEnv('GROQ_API_KEY', 'test-key');
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ text: 'ಕನ್ನಡ' }) });
    vi.stubGlobal('fetch', fetchMock);

    const text = await transcribeAudio(Buffer.from('audio'), { mimeType: 'audio/webm' });

    expect(text).toBe('ಕನ್ನಡ');
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    expect(request.body).toBeInstanceOf(FormData);
    expect((request.body as FormData).has('language')).toBe(false);
  });
});
