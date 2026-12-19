import { describe, it, expect, vi } from 'vitest';
import { MovementType } from '@prisma/client';

vi.mock('../lib/prisma', () => ({ prisma: {} }));

import { postMovement } from '../modules/ledger/ledger.service';

const base = { companyId: 'c1', actorId: 'u1', siteId: 's1', batchId: 'b1' };

describe('movement direction must match the type', () => {
  const wrong: [MovementType, number][] = [
    [MovementType.ISSUE, 5],
    [MovementType.TRANSFER_OUT, 5],
    [MovementType.RETURN, 5],
    [MovementType.OPENING, -5],
    [MovementType.RECEIPT, -5],
    [MovementType.TRANSFER_IN, -5],
  ];
  for (const [type, quantity] of wrong) {
    it(`${type} with quantity ${quantity} is rejected`, async () => {
      await expect(postMovement({ ...base, type, quantity })).rejects.toThrow('must');
    });
  }
});
