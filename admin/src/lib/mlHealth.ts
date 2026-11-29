export type MlHealthModels = {
  detector: string;
  zone_grid: string;
  yield: string;
  score_rules: string;
};

export type MlHealth = {
  status: 'ok';
  models: MlHealthModels;
};

const MODEL_KEYS: (keyof MlHealthModels)[] = [
  'detector',
  'zone_grid',
  'yield',
  'score_rules',
];

export function parseMlHealth(body: unknown): MlHealth | null {
  if (typeof body !== 'object' || body === null) return null;
  const record = body as Record<string, unknown>;
  if (record.status !== 'ok') return null;
  const models = record.models;
  if (typeof models !== 'object' || models === null) return null;
  const modelRecord = models as Record<string, unknown>;
  const parsed: MlHealthModels = {
    detector: '',
    zone_grid: '',
    yield: '',
    score_rules: '',
  };
  for (const key of MODEL_KEYS) {
    const value = modelRecord[key];
    if (typeof value !== 'string' || value.trim() === '') return null;
    parsed[key] = value;
  }
  return { status: 'ok', models: parsed };
}

export const readMlHealth = parseMlHealth;
export const parseMlHealthResponse = parseMlHealth;
export const mlHealthParser = parseMlHealth;
export default parseMlHealth;
