import 'server-only';
import { AppError } from '@/lib/api-error';
import { getDb } from '@/lib/db';
import type { AddCartItemInput, CartDto, CartItemDto, CartOwner } from './cart.types';

function computeCartDto(cartId: string, items: CartItemDto[]): CartDto {
  const estimatedSubtotalPaise = items.reduce((sum, item) => sum + item.lineTotalPaise, 0);
  return { id: cartId, items, estimatedSubtotalPaise };
}

export interface CartRepository {
  getCart(owner: CartOwner): Promise<CartDto>;
  mergeGuestCart(guestToken: string, userId: string): Promise<void>;
  addItem(owner: CartOwner, input: AddCartItemInput): Promise<CartDto>;
  updateItemQty(owner: CartOwner, itemId: string, qty: number): Promise<CartDto>;
  deleteItem(owner: CartOwner, itemId: string): Promise<CartDto>;
}

async function loadPublishedCartItems(cartId: string): Promise<CartItemDto[]> {
  const db = getDb();
  const rows = await db.cartItem.findMany({
    where: { cartId },
    orderBy: { createdAt: 'asc' },
    include: {
      variant: { include: { product: true } },
      batch: true,
    },
  });

  return rows
    .filter((row) => {
      if (row.variant.product.status !== 'published') {
        return false;
      }
      if (row.fulfilmentMode === 'preorder' && (!row.batch || !row.batch.isActive)) {
        return false;
      }
      return true;
    })
    .map((row) => {
      const unitPricePaise = Number(row.variant.pricePaise);
      return {
        id: row.id,
        variantId: row.variantId,
        sku: row.variant.sku,
        productId: row.variant.productId,
        productTitle: row.variant.product.title,
        variantTitle: row.variant.title,
        mode: row.fulfilmentMode,
        batchId: row.batchId,
        dispatchDate: row.batch ? row.batch.dispatchDate.toISOString() : null,
        qty: row.qty,
        unitPricePaise,
        lineTotalPaise: unitPricePaise * row.qty,
      };
    });
}

async function findExistingCartId(owner: CartOwner): Promise<string | null> {
  const db = getDb();
  const cart =
    owner.kind === 'user'
      ? await db.cart.findUnique({ where: { userId: owner.userId }, select: { id: true } })
      : await db.cart.findUnique({ where: { guestToken: owner.guestToken }, select: { id: true } });
  return cart?.id ?? null;
}

async function findOrCreateCartId(owner: CartOwner): Promise<string> {
  const db = getDb();
  if (owner.kind === 'user') {
    const cart = await db.cart.upsert({
      where: { userId: owner.userId },
      update: {},
      create: { userId: owner.userId },
      select: { id: true },
    });
    return cart.id;
  }

  const cart = await db.cart.upsert({
    where: { guestToken: owner.guestToken },
    update: {},
    create: { guestToken: owner.guestToken },
    select: { id: true },
  });
  return cart.id;
}

async function assertItemStockAvailable(
  variantId: string,
  mode: 'ready' | 'preorder',
  batchId: string | null,
  requestedQty: number,
) {
  const db = getDb();
  const variant = await db.variant.findUnique({
    where: { id: variantId },
    include: { product: true, inventory: true },
  });
  if (!variant || variant.product.status !== 'published') {
    throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Product variant is unavailable.');
  }

  if (mode === 'ready') {
    const inv = variant.inventory;
    const available = inv ? inv.onHand - inv.reserved - inv.allocated : 0;
    if (available < requestedQty) {
      throw new AppError(409, 'CONFLICT', 'Insufficient ready stock available.');
    }
    return;
  }

  if (!batchId) {
    throw new AppError(400, 'BAD_REQUEST', 'Pre-order batchId is required.');
  }
  const batch = await db.preorderBatch.findFirst({
    where: { id: batchId, variantId, isActive: true },
  });
  if (!batch || batch.capacity - batch.reserved - batch.allocated < requestedQty) {
    throw new AppError(409, 'CONFLICT', 'Insufficient pre-order capacity available.');
  }
}

export const prismaCartRepository: CartRepository = {
  async getCart(owner) {
    const cartId = await findExistingCartId(owner);
    if (!cartId) {
      return { id: '', items: [], estimatedSubtotalPaise: 0 };
    }
    const items = await loadPublishedCartItems(cartId);
    return computeCartDto(cartId, items);
  },

  async mergeGuestCart(guestToken, userId) {
    const db = getDb();
    await db.$transaction(async (tx) => {
      const guestCart = await tx.cart.findUnique({
        where: { guestToken },
        include: { items: true },
      });
      if (!guestCart) {
        return;
      }

      if (guestCart.items.length === 0) {
        await tx.cart.delete({ where: { id: guestCart.id } });
        return;
      }

      const userCart = await tx.cart.upsert({
        where: { userId },
        update: {},
        create: { userId },
        select: { id: true },
      });

      await tx.$queryRaw`SELECT id FROM "carts" WHERE id = ${userCart.id}::uuid FOR UPDATE`;

      for (const gItem of guestCart.items) {
        const existing = await tx.cartItem.findFirst({
          where: {
            cartId: userCart.id,
            variantId: gItem.variantId,
            fulfilmentMode: gItem.fulfilmentMode,
            batchId: gItem.batchId,
          },
        });
        const mergedQty = Math.min(20, (existing?.qty ?? 0) + gItem.qty);
        if (existing) {
          await tx.cartItem.update({ where: { id: existing.id }, data: { qty: mergedQty } });
        } else {
          await tx.cartItem.create({
            data: {
              cartId: userCart.id,
              variantId: gItem.variantId,
              fulfilmentMode: gItem.fulfilmentMode,
              batchId: gItem.batchId,
              qty: mergedQty,
            },
          });
        }
      }

      await tx.cart.delete({ where: { id: guestCart.id } });
    });
  },

  async addItem(owner, input) {
    const db = getDb();
    const cartId = await findOrCreateCartId(owner);

    await db.$transaction(async (tx) => {
      // Serialize concurrent addItem calls for the same cart.
      await tx.$queryRaw`SELECT id FROM "carts" WHERE id = ${cartId}::uuid FOR UPDATE`;

      const existing = await tx.cartItem.findFirst({
        where: {
          cartId,
          variantId: input.variantId,
          fulfilmentMode: input.mode,
          batchId: input.batchId,
        },
      });
      const nextQty = (existing?.qty ?? 0) + input.qty;
      if (nextQty > 20) {
        throw new AppError(422, 'UNPROCESSABLE_ENTITY', 'Maximum quantity per item is 20.');
      }

      await assertItemStockAvailable(input.variantId, input.mode, input.batchId, nextQty);

      if (existing) {
        await tx.cartItem.update({ where: { id: existing.id }, data: { qty: nextQty } });
      } else {
        await tx.cartItem.create({
          data: {
            cartId,
            variantId: input.variantId,
            fulfilmentMode: input.mode,
            batchId: input.batchId,
            qty: nextQty,
          },
        });
      }
    });

    const items = await loadPublishedCartItems(cartId);
    return computeCartDto(cartId, items);
  },

  async updateItemQty(owner, itemId, qty) {
    const db = getDb();
    const cartId = await findExistingCartId(owner);
    if (!cartId) {
      throw new AppError(404, 'NOT_FOUND', 'Cart item not found.');
    }

    const item = await db.cartItem.findFirst({ where: { id: itemId, cartId } });
    if (!item) {
      throw new AppError(404, 'NOT_FOUND', 'Cart item not found.');
    }

    await assertItemStockAvailable(item.variantId, item.fulfilmentMode, item.batchId, qty);
    await db.cartItem.update({ where: { id: item.id }, data: { qty } });

    const items = await loadPublishedCartItems(cartId);
    return computeCartDto(cartId, items);
  },

  async deleteItem(owner, itemId) {
    const db = getDb();
    const cartId = await findExistingCartId(owner);
    if (!cartId) {
      throw new AppError(404, 'NOT_FOUND', 'Cart item not found.');
    }

    const deleted = await db.cartItem.deleteMany({ where: { id: itemId, cartId } });
    if (deleted.count === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Cart item not found.');
    }

    const items = await loadPublishedCartItems(cartId);
    return computeCartDto(cartId, items);
  },
};
