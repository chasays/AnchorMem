import { z } from "zod";

export const memoryKindSchema = z.enum([
  "episode",
  "fact",
  "preference",
  "procedure",
]);

export const memoryStatusSchema = z.enum(["active", "superseded", "deleted"]);
export const sensitivitySchema = z.enum(["low", "medium", "high"]);
export const eventTypeSchema = z.enum([
  "memory_written",
  "memory_superseded",
  "memory_soft_deleted",
  "memory_hard_deleted",
  "memory_exported",
  "candidate_extracted",
]);

export const sourceInfoSchema = z.object({
  app: z.string().optional(),
  conversationId: z.string().optional(),
  messageId: z.string().optional(),
  uri: z.string().optional(),
  actor: z.string().optional(),
});

export const extractedCandidateSchema = z.object({
  kind: z.enum(["fact", "preference"]),
  content: z.string(),
  confidence: z.number(),
  evidence: z.string(),
});

export const memoryRecordSchema = z.object({
  id: z.string(),
  kind: memoryKindSchema,
  status: memoryStatusSchema,
  title: z.string().nullable(),
  content: z.string(),
  canonicalKey: z.string().nullable(),
  tags: z.array(z.string()),
  importance: z.number().int(),
  sensitivity: sensitivitySchema,
  source: sourceInfoSchema,
  metadata: z.record(z.string(), z.unknown()),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
  supersededAt: z.string().datetime().nullable(),
});

export const provenanceLinkSchema = z.object({
  relation: z.string(),
  targetId: z.string(),
});

export const memoryLinkSchema = z.object({
  id: z.string(),
  fromMemoryId: z.string(),
  toMemoryId: z.string(),
  relation: z.string(),
  createdAt: z.string().datetime(),
});

export const memoryEventSchema = z.object({
  id: z.string(),
  memoryId: z.string().nullable(),
  eventType: eventTypeSchema,
  payload: z.record(z.string(), z.unknown()),
  createdAt: z.string().datetime(),
  actor: z.string(),
});

export const readMemoryItemSchema = z.object({
  memory: memoryRecordSchema,
  score: z.number(),
  match: z.object({
    keywordScore: z.number().nullable(),
    vectorScore: z.number().nullable(),
  }),
  provenance: z.array(provenanceLinkSchema),
  history: z.array(memoryRecordSchema),
});

export const writeMemoryInputSchema = z.object({
  kind: memoryKindSchema,
  content: z.string(),
  title: z.string().optional(),
  canonicalKey: z.string().optional(),
  tags: z.array(z.string()).optional(),
  importance: z.number().int().min(1).max(5).optional(),
  sensitivity: sensitivitySchema.optional(),
  source: sourceInfoSchema.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  extractCandidates: z.boolean().optional(),
  allowExternalModel: z.boolean().optional(),
});

export const readMemoryInputSchema = z
  .object({
    id: z.string().optional(),
    query: z.string().optional(),
    kinds: z.array(memoryKindSchema).optional(),
    tags: z.array(z.string()).optional(),
    limit: z.number().int().min(1).max(50).optional(),
    includeDeleted: z.boolean().optional(),
    includeHistory: z.boolean().optional(),
    timeFrom: z.string().datetime().optional(),
    timeTo: z.string().datetime().optional(),
    allowExternalModel: z.boolean().optional(),
  })
  .superRefine((value, context) => {
    if (!value.id && !value.query) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Either id or query must be provided.",
        path: ["id"],
      });
    }
  });

export const forgetMemoryInputSchema = z.object({
  id: z.string(),
  mode: z.enum(["soft", "hard"]).optional(),
  reason: z.string().optional(),
});

export const exportMemoryInputSchema = z.object({
  format: z.literal("json").optional(),
  kinds: z.array(memoryKindSchema).optional(),
  includeDeleted: z.boolean().optional(),
  includeEvents: z.boolean().optional(),
  since: z.string().datetime().optional(),
});

export const writeMemoryOutputSchema = z.object({
  memoryId: z.string(),
  status: z.enum(["stored", "superseded_previous"]),
  kind: memoryKindSchema,
  indexed: z.object({
    keyword: z.boolean(),
    vector: z.boolean(),
  }),
  warnings: z.array(z.string()),
  candidateMemories: z.array(extractedCandidateSchema),
});

export const readMemoryOutputSchema = z.object({
  results: z.array(readMemoryItemSchema),
  total: z.number().int(),
});

export const forgetMemoryOutputSchema = z.object({
  id: z.string(),
  mode: z.enum(["soft", "hard"]),
  status: z.literal("deleted"),
});

export const exportMemoryOutputSchema = z.object({
  schemaVersion: z.literal("memory-export-v1"),
  exportedAt: z.string().datetime(),
  memories: z.array(memoryRecordSchema),
  links: z.array(memoryLinkSchema),
  events: z.array(memoryEventSchema),
});
