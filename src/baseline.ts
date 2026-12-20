import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

export type BaselineSeverity = 'low' | 'medium' | 'high';

export interface BaselineTool {
  name: string;
  descriptionHash: string;
  schemaHash: string;
  tokens: number;
}

export interface Baseline {
  baselineVersion: 1;
  toolVersion: string;
  createdAt: string;
  source: string;
  serverInfo?: unknown;
  totalTokens: number;
  tools: BaselineTool[];
}

export interface BaselineSnapshot {
  toolVersion: string;
  source: string;
  serverInfo?: unknown;
  totalTokens: number;
  tools: Array<{
    name: string;
    description?: string;
    inputSchema?: unknown;
    tokens: number;
  }>;
}

export interface DriftOptions {
  failOn?: BaselineSeverity;
  maxTokenIncrease?: number;
}

export interface DriftFinding {
  ruleId: string;
  severity: BaselineSeverity;
  toolName?: string;
  message: string;
}

export interface DriftReport {
  passed: boolean;
  findings: DriftFinding[];
  addedTools: string[];
  removedTools: string[];
  changedTools: string[];
  tokenDelta: number;
  baselineTotalTokens: number;
  currentTotalTokens: number;
}

function stable(value: unknown): string {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object).filter((key) => object[key] !== undefined).sort().map((key) => `${JSON.stringify(key)}:${stable(object[key])}`).join(',')}}`;
}

function hash(value: unknown): string {
  return createHash('sha256').update(stable(value)).digest('hex');
}

export function createBaseline(snapshot: BaselineSnapshot): Baseline {
  return {
    baselineVersion: 1,
    toolVersion: snapshot.toolVersion,
    createdAt: new Date().toISOString(),
    source: snapshot.source,
    ...(snapshot.serverInfo === undefined ? {} : { serverInfo: snapshot.serverInfo }),
    totalTokens: snapshot.totalTokens,
    tools: snapshot.tools.map((tool) => ({
      name: tool.name,
      descriptionHash: hash(tool.description ?? ''),
      schemaHash: hash(tool.inputSchema ?? {}),
      tokens: tool.tokens,
    })),
  };
}

export async function loadBaseline(path: string): Promise<Baseline> {
  let value: unknown;
  try {
    value = JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    throw new Error(`Unable to load baseline: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!value || typeof value !== 'object' || (value as Baseline).baselineVersion !== 1 || !Array.isArray((value as Baseline).tools)) {
    throw new Error('Invalid baseline: expected baselineVersion 1 and tools array');
  }
  const baseline = value as Baseline;
  if (typeof baseline.totalTokens !== 'number' || !Number.isFinite(baseline.totalTokens) || baseline.totalTokens < 0) {
    throw new Error('Invalid baseline: totalTokens must be a finite number >= 0');
  }
  const names = new Set<string>();
  baseline.tools.forEach((tool, index) => {
    if (!tool || typeof tool !== 'object') throw new Error(`Invalid baseline: tools[${index}] must be an object`);
    if (typeof tool.name !== 'string' || tool.name.trim().length === 0) throw new Error(`Invalid baseline: tools[${index}].name must be a non-empty string`);
    if (names.has(tool.name)) throw new Error(`Invalid baseline: duplicate tool name '${tool.name}'`);
    names.add(tool.name);
    for (const field of ['descriptionHash', 'schemaHash'] as const) {
      if (typeof tool[field] !== 'string' || !/^[0-9a-f]{64}$/.test(tool[field])) throw new Error(`Invalid baseline: tools[${index}].${field} must be a 64-character lowercase hex string`);
    }
    if (typeof tool.tokens !== 'number' || !Number.isFinite(tool.tokens) || tool.tokens < 0) throw new Error(`Invalid baseline: tools[${index}].tokens must be a finite number >= 0`);
  });
  return value as Baseline;
}

export function checkDrift(
  baseline: Baseline,
  snapshot: BaselineSnapshot,
  options: DriftOptions = {},
): DriftReport {
  const current = createBaseline(snapshot);
  const findings: DriftFinding[] = [];
  const before = new Map(baseline.tools.map((tool) => [tool.name, tool]));
  const after = new Map(current.tools.map((tool) => [tool.name, tool]));
  const addedTools = [...after.keys()].filter((name) => !before.has(name));
  const removedTools = [...before.keys()].filter((name) => !after.has(name));
  const changedTools: string[] = [];

  for (const name of addedTools) {
    findings.push({ ruleId: 'DRIFT-002', severity: 'medium', toolName: name, message: `Tool added: ${name}` });
  }
  for (const name of removedTools) {
    findings.push({ ruleId: 'DRIFT-002', severity: 'medium', toolName: name, message: `Tool removed: ${name}` });
  }
  for (const [name, tool] of after) {
    const old = before.get(name);
    if (!old) continue;
    if (old.descriptionHash !== tool.descriptionHash) {
      changedTools.push(name);
      findings.push({ ruleId: 'DRIFT-001', severity: 'high', toolName: name, message: `Tool description changed: ${name}` });
    }
    if (old.schemaHash !== tool.schemaHash) {
      if (!changedTools.includes(name)) changedTools.push(name);
      findings.push({ ruleId: 'DRIFT-003', severity: 'high', toolName: name, message: `Tool input schema changed: ${name}` });
    }
  }

  const tokenDelta = current.totalTokens - baseline.totalTokens;
  if (options.maxTokenIncrease !== undefined && tokenDelta > options.maxTokenIncrease) {
    findings.push({ ruleId: 'DRIFT-004', severity: 'high', message: `Token increase ${tokenDelta} exceeds maximum ${options.maxTokenIncrease}` });
  }
  const rank = { low: 0, medium: 1, high: 2 };
  const threshold = rank[options.failOn ?? 'high'];
  return {
    passed: !findings.some((finding) => rank[finding.severity] >= threshold),
    findings,
    addedTools,
    removedTools,
    changedTools,
    tokenDelta,
    baselineTotalTokens: baseline.totalTokens,
    currentTotalTokens: current.totalTokens,
  };
}
