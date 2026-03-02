export type MemoryKind = "episode" | "fact" | "preference" | "procedure";
export type MemoryStatus = "active" | "superseded" | "deleted";
export type Sensitivity = "low" | "medium" | "high";
export type EventType =
  | "memory_written"
  | "memory_superseded"
  | "memory_soft_deleted"
  | "memory_hard_deleted"
  | "memory_exported"
  | "candidate_extracted";

export type ToolErrorCode =
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "PROVIDER_DISABLED"
  | "INTERNAL_ERROR";

export interface SourceInfo {
  app?: string;
  conversationId?: string;
  messageId?: string;
  uri?: string;
  actor?: string;
}

export interface ExtractedCandidate {
  kind: "fact" | "preference";
  content: string;
  confidence: number;
  evidence: string;
}

export interface WriteMemoryInput {
  kind: MemoryKind;
  content: string;
  title?: string;
  canonicalKey?: string;
  tags?: string[];
  importance?: number;
  sensitivity?: Sensitivity;
  source?: SourceInfo;
  metadata?: Record<string, unknown>;
  extractCandidates?: boolean;
  allowExternalModel?: boolean;
}

export interface WriteMemoryResult {
  memoryId: string;
  status: "stored" | "superseded_previous";
  kind: MemoryKind;
  indexed: {
    keyword: boolean;
    vector: boolean;
  };
  warnings: string[];
  candidateMemories: ExtractedCandidate[];
}

export interface ReadMemoryInput {
  id?: string;
  query?: string;
  kinds?: MemoryKind[];
  tags?: string[];
  limit?: number;
  includeDeleted?: boolean;
  includeHistory?: boolean;
  timeFrom?: string;
  timeTo?: string;
  allowExternalModel?: boolean;
}

export interface ProvenanceLink {
  relation: string;
  targetId: string;
}

export interface ReadMemoryItem {
  memory: MemoryRecord;
  score: number;
  match: {
    keywordScore: number | null;
    vectorScore: number | null;
  };
  provenance: ProvenanceLink[];
  history: MemoryRecord[];
}

export interface ReadMemoryResult {
  results: ReadMemoryItem[];
  total: number;
}

export interface ForgetMemoryInput {
  id: string;
  mode?: "soft" | "hard";
  reason?: string;
}

export interface ForgetMemoryResult {
  id: string;
  mode: "soft" | "hard";
  status: "deleted";
}

export interface ExportMemoryInput {
  format?: "json";
  kinds?: MemoryKind[];
  includeDeleted?: boolean;
  includeEvents?: boolean;
  since?: string;
}

export interface MemoryExport {
  schemaVersion: "memory-export-v1";
  exportedAt: string;
  memories: MemoryRecord[];
  links: MemoryLinkRecord[];
  events: MemoryEventRecord[];
}

export interface MemoryService {
  writeMemory(input: WriteMemoryInput): Promise<WriteMemoryResult>;
  readMemory(input: ReadMemoryInput): Promise<ReadMemoryResult>;
  forgetMemory(input: ForgetMemoryInput): Promise<ForgetMemoryResult>;
  exportMemory(input: ExportMemoryInput): Promise<MemoryExport>;
}

export interface EmbeddingProvider {
  isEnabled(): boolean;
  embed(text: string): Promise<number[]>;
  modelId(): string;
}

export interface ExtractionProvider {
  isEnabled(): boolean;
  extractCandidates(text: string): Promise<ExtractedCandidate[]>;
  modelId(): string;
}

export interface MemoryRecord {
  id: string;
  kind: MemoryKind;
  status: MemoryStatus;
  title: string | null;
  content: string;
  canonicalKey: string | null;
  tags: string[];
  importance: number;
  sensitivity: Sensitivity;
  source: SourceInfo;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  supersededAt: string | null;
}

export interface MemoryLinkRecord {
  id: string;
  fromMemoryId: string;
  toMemoryId: string;
  relation: string;
  createdAt: string;
}

export interface MemoryEventRecord {
  id: string;
  memoryId: string | null;
  eventType: EventType;
  payload: Record<string, unknown>;
  createdAt: string;
  actor: string;
}

export interface MemoryEmbeddingRecord {
  memoryId: string;
  modelId: string;
  dimensions: number;
  vector: number[];
  contentHash: string;
  createdAt: string;
}
