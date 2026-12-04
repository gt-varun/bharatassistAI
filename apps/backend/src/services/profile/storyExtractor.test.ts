import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocked = vi.hoisted(() => ({ callAI: vi.fn() }));
vi.mock('../ai/aiGateway.js', () => ({ callAI: mocked.callAI }));

import { extractProfileFromStory } from './storyExtractor.js';

describe('profile story extraction', () => {
  beforeEach(() => vi.clearAllMocks());

  it('still captures a city, state, age, occupation, and income when the AI is offline', async () => {
    mocked.callAI.mockResolvedValue({ provider: 'offline', text: '' });
    const profile = await extractProfileFromStory(
      'I am Priya, a 20 year old student from Bhopal in Madhya Pradesh. My family earns about ₹2 lakh a year.',
      'en'
    );
    expect(profile).toMatchObject({
      fullName: 'Priya', currentState: 'Madhya Pradesh', age: 20,
      occupationCategory: 'student', incomeBand: '1l_2_5l'
    });
  });

  it('normalizes partial or non-canonical AI values and does not discard the whole story', async () => {
    mocked.callAI.mockResolvedValue({ provider: 'ollama', text: '{"currentState":"Bhopal","age":"20 years","occupationCategory":"student"}' });
    const profile = await extractProfileFromStory('I am a student from Bhopal and I am 20 years old.', 'en');
    expect(profile).toMatchObject({ currentState: 'Madhya Pradesh', age: 20, occupationCategory: 'student' });
  });
});
