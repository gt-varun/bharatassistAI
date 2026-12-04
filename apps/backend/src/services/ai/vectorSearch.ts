import { SchemeEmbeddingModel } from '../../models/SchemeEmbedding.js';
import { embed, cosineSimilarity } from './embeddingProvider.js';
import { logger } from '../../utils/logger.js';

export interface VectorHit {
  schemeId: string;
  score: number;
}

/**
 * Semantic retrieval over the local PostgreSQL vector records. The scheme
 * catalogue is intentionally bounded, so cosine scoring in the API process
 * avoids requiring a hosted vector extension for local development.
 */
export async function semanticSearch(query: string, limit = 50): Promise<VectorHit[]> {
  const all = await SchemeEmbeddingModel.find({}).lean();
  if (all.length === 0) {
    logger.debug('No scheme embeddings indexed; skipping the semantic arm.');
    return [];
  }

  const queryVector = await embed(query);
  if (!queryVector.length) return [];
  return all
    .map((row: any) => ({ schemeId: String(row.schemeId), score: cosineSimilarity(queryVector, row.embedding) }))
    .filter((hit: VectorHit) => hit.score > 0)
    .sort((a: VectorHit, b: VectorHit) => b.score - a.score)
    .slice(0, limit);
}

/** Reciprocal Rank Fusion combines keyword and cosine-similarity rankings. */
export function reciprocalRankFusion(rankings: string[][], weights: number[] = [], k = 60): Map<string, number> {
  const fused = new Map<string, number>();
  rankings.forEach((ranking, armIndex) => {
    const weight = weights[armIndex] ?? 1;
    ranking.forEach((id, position) => {
      fused.set(id, (fused.get(id) || 0) + weight / (k + position + 1));
    });
  });
  return fused;
}
