import type { ProductDefinition } from '../core/types';
import { tentProduct } from './tent/definition';

const products: Record<string, ProductDefinition> = {
  [tentProduct.id]: tentProduct,
};

export const defaultProductId = tentProduct.id;

export function getProduct(id: string): ProductDefinition | undefined {
  return products[id];
}

export function listProducts() {
  return Object.values(products);
}
