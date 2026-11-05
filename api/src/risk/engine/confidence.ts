import type { RiskModelConfig } from './config';
import type { Exposure } from './features';
import type { DataQuality, DataState } from './types';

export interface ConfidenceResult {
  confidence: number;
  dataQuality: DataQuality;
  components: { volume: number; diversity: number; span: number; recency: number };
}

/**
 * How much the score can be trusted — deliberately independent from the score itself.
 * Volume saturates (10 tests is not 2× better than 5), diversity counts distinct campaigns,
 * span rewards observations spread over time, recency penalises stale data. One observation
 * therefore can never reach a high confidence.
 */
export function computeConfidence(exposures: Exposure[], config: RiskModelConfig): ConfidenceResult {
  const c = config.confidence;
  const considered = exposures.filter((e) => e.ageDays <= c.recencyZeroDays);
  if (considered.length === 0) return { confidence: 0, dataQuality: 'LOW', components: { volume: 0, diversity: 0, span: 0, recency: 0 } };

  const volume = 1 - Math.exp(-considered.length / c.volumeScale);
  const campaigns = new Set(considered.map((e) => e.campaignId ?? e.id)).size;
  const diversity = Math.min(1, campaigns / c.diversityTarget);
  const oldest = Math.max(...considered.map((e) => e.ageDays));
  const newest = Math.min(...considered.map((e) => e.ageDays));
  const span = Math.min(1, (oldest - newest) / c.spanTargetDays);
  const recency = newest <= c.recencyFullDays ? 1 : Math.max(0, 1 - (newest - c.recencyFullDays) / (c.recencyZeroDays - c.recencyFullDays));

  const w = c.weights;
  const confidence = Math.round(100 * (w.volume * volume + w.diversity * diversity + w.span * span + w.recency * recency));
  const dataQuality: DataQuality = confidence >= c.highFrom && recency >= 0.5 ? 'HIGH' : confidence >= c.lowBelow ? 'MEDIUM' : 'LOW';
  return { confidence, dataQuality, components: { volume, diversity, span, recency } };
}

export function dataStateFor(exposureCount: number, confidence: number, config: RiskModelConfig): DataState {
  if (exposureCount === 0) return 'NO_DATA';
  if (confidence < config.confidence.lowBelow) return 'LOW_CONFIDENCE';
  if (confidence >= config.confidence.highFrom) return 'HIGH_CONFIDENCE';
  return 'MEASURED';
}
