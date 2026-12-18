import 'server-only';
import { prismaCartRepository, type CartRepository } from './cart.repository';
import type { AddCartItemInput, CartDto, CartOwner } from './cart.types';

export interface CartDependencies {
  repository: CartRepository;
}

const defaultDeps: CartDependencies = {
  repository: prismaCartRepository,
};

export async function getCart(
  owner: CartOwner,
  deps: CartDependencies = defaultDeps,
): Promise<CartDto> {
  return deps.repository.getCart(owner);
}

export async function mergeGuestCartIntoUser(
  guestToken: string,
  userId: string,
  deps: CartDependencies = defaultDeps,
): Promise<void> {
  return deps.repository.mergeGuestCart(guestToken, userId);
}

export async function addCartItem(
  owner: CartOwner,
  input: AddCartItemInput,
  deps: CartDependencies = defaultDeps,
): Promise<CartDto> {
  return deps.repository.addItem(owner, input);
}

export async function updateCartItemQty(
  owner: CartOwner,
  itemId: string,
  qty: number,
  deps: CartDependencies = defaultDeps,
): Promise<CartDto> {
  return deps.repository.updateItemQty(owner, itemId, qty);
}

export async function deleteCartItem(
  owner: CartOwner,
  itemId: string,
  deps: CartDependencies = defaultDeps,
): Promise<CartDto> {
  return deps.repository.deleteItem(owner, itemId);
}
