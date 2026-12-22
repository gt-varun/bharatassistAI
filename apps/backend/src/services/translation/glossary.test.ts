import { describe, expect, it } from 'vitest';
import { glossaryInstruction } from './glossary.js';

describe('glossaryInstruction', () => {
  it('requires mixed-language speech to be fully translated into the chosen language', () => {
    const instruction = glossaryInstruction('kn');
    expect(instruction).toContain('The source may be in any supported Indian language or may mix languages and scripts.');
    expect(instruction).toContain('Translate its full meaning into the target language.');
    expect(instruction).toContain('Do not leave phrases in the source language or mix scripts');
  });
});
