import 'server-only';
import {
  requireAdminWithMfa,
  type IdentityDependencies,
} from '@/modules/identity/identity.service';
import { prismaInventoryRepository, type InventoryRepository } from './inventory.repository';
import type {
  AdjustInventoryInput,
  CreatePreorderBatchInput,
  InventoryDto,
  PreorderBatchDto,
  ReservationDto,
  ReserveItemsRequest,
} from './inventory.types';

export interface InventoryDependencies {
  repository: InventoryRepository;
  identityDeps?: IdentityDependencies;
}

const defaultDeps: InventoryDependencies = {
  repository: prismaInventoryRepository,
};

export async function adjustInventoryForAdmin(
  input: AdjustInventoryInput,
  deps: InventoryDependencies = defaultDeps,
): Promise<InventoryDto> {
  const admin = await requireAdminWithMfa(deps.identityDeps);
  return deps.repository.adjustInventory(input, {
    actorId: admin.userId,
    actorRole: admin.role,
  });
}

export async function createPreorderBatchForAdmin(
  input: CreatePreorderBatchInput,
  deps: InventoryDependencies = defaultDeps,
): Promise<PreorderBatchDto> {
  const admin = await requireAdminWithMfa(deps.identityDeps);
  return deps.repository.createPreorderBatch(input, {
    actorId: admin.userId,
    actorRole: admin.role,
  });
}

export async function reserveStockForCheckout(
  input: ReserveItemsRequest,
  deps: InventoryDependencies = defaultDeps,
): Promise<ReservationDto[]> {
  return deps.repository.reserveItems(input);
}

export async function allocateStockForOrder(
  referenceId: string,
  deps: InventoryDependencies = defaultDeps,
): Promise<number> {
  return deps.repository.allocateReservationsForReference(referenceId);
}

export async function releaseStockReservation(
  reservationId: string,
  deps: InventoryDependencies = defaultDeps,
): Promise<boolean> {
  return deps.repository.releaseReservation(reservationId);
}

export async function expireStaleReservations(
  now?: Date,
  limit?: number,
  deps: InventoryDependencies = defaultDeps,
): Promise<number> {
  return deps.repository.expireActiveReservations(now, limit);
}
