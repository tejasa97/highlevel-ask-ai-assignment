import { z } from "zod";
import { idOf } from "../../registry/ids.js";

// Opportunities and pipelines. M04's actions come after v1; M03 Convert lead already creates opportunities.

export const Pipeline = z.object({
  id: idOf("pipeline"),
  name: z.string(),
  stages: z.array(z.object({ id: idOf("stage"), name: z.string(), probability: z.number().min(0).max(100) })),
  status: z.enum(["active", "archived"]),
  createdAt: z.string(),
});
export type Pipeline = z.infer<typeof Pipeline>;

export const Opportunity = z.object({
  id: idOf("opportunity"),
  name: z.string(),
  contactId: idOf("contact"),
  leadId: idOf("lead").nullable(),
  pipelineId: idOf("pipeline"),
  stageId: idOf("stage"),
  value: z.number().min(0),
  currency: z.literal("USD"),
  ownerId: idOf("user").nullable(),
  status: z.enum(["open", "won", "lost"]),
  expectedCloseDate: z.string().nullable(),
  lostReason: z.string().nullable(),
  createdAt: z.string(),
  closedAt: z.string().nullable(),
});
export type Opportunity = z.infer<typeof Opportunity>;
