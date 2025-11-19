import { z } from 'zod';

export const SupportedOrderType = z.literal('market');
export type SupportedOrderType = z.infer<typeof SupportedOrderType>;

export const OrderStatusValues = [
  'pending',
  'routing',
  'building',
  'submitted',
  'confirmed',
  'failed'
] as const;

export type OrderStatus = (typeof OrderStatusValues)[number];

export const OrderSideSchema = z.enum(['buy', 'sell']);
export type OrderSide = z.infer<typeof OrderSideSchema>;

export const OrderRequestSchema = z.object({
  customerId: z.string().min(1).optional(),
  baseSymbol: z.string().min(2),
  quoteSymbol: z.string().min(2),
  amount: z.number().positive(),
  side: OrderSideSchema,
  slippageBps: z.number().min(10).max(1000)
});

export type OrderRequestPayload = z.infer<typeof OrderRequestSchema>;

export interface OrderRecord extends OrderRequestPayload {
  id: string;
  orderType: SupportedOrderType;
  status: OrderStatus;
  venue?: DexVenue | undefined;
  executionPrice?: number | undefined;
  txHash?: string | undefined;
  failureReason?: string | undefined;
  createdAt: Date;
  updatedAt: Date;
}

export type DexVenue = 'raydium' | 'meteora';

export const StatusSequence: OrderStatus[] = [
  'pending',
  'routing',
  'building',
  'submitted',
  'confirmed'
];

export interface StatusUpdate {
  orderId: string;
  status: OrderStatus;
  timestamp: string;
  venue?: DexVenue;
  txHash?: string;
  executionPrice?: number;
  failureReason?: string;
}

