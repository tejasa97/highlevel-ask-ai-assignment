import { z } from "zod";
import { idOf } from "../../registry/ids.js";

export const PAYMENT_METHODS = ["card", "bank_transfer", "cash", "check"] as const;
export const FAILURE_CODES = ["card_declined", "insufficient_funds", "expired_card", "bank_rejected"] as const;

/** A link sent to a customer asking them to pay an amount, optionally for an invoice. */
export const PaymentRequest = z.object({
  id: idOf("payment_request"),
  contactId: idOf("contact"),
  invoiceId: idOf("invoice").nullable(),
  amount: z.number().positive(),
  description: z.string(),
  status: z.enum(["pending", "paid", "cancelled"]),
  link: z.string(),
  paymentId: idOf("payment").nullable().describe("the payment that settled it"),
  createdBy: z.string(),
  createdAt: z.string(),
  paidAt: z.string().nullable(),
  cancelledAt: z.string().nullable(),
});
export type PaymentRequest = z.infer<typeof PaymentRequest>;

export const Payment = z.object({
  id: idOf("payment"),
  contactId: idOf("contact"),
  amount: z.number().positive(),
  currency: z.literal("USD"),
  method: z.enum(PAYMENT_METHODS),
  status: z.enum(["succeeded", "failed"]),
  failure: z.object({ code: z.enum(FAILURE_CODES), message: z.string() }).nullable(),
  paymentRequestId: idOf("payment_request").nullable(),
  /** Which invoices this money paid; what's left is `unallocated`. */
  allocations: z.array(z.object({ invoiceId: idOf("invoice"), amount: z.number(), at: z.string() })),
  unallocated: z.number(),
  recordedBy: z.string(),
  createdAt: z.string(),
});
export type Payment = z.infer<typeof Payment>;
