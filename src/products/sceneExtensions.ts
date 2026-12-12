import type { ComponentType } from 'react';
import type { ModelDefinition } from '../core/types';
import { TentSceneExtras } from './tent/TentSceneExtras';

/**
 * Product-specific 3D additions (generated geometry, special lighting...), referenced by
 * ProductDefinition.sceneExtensionId so the generic viewer stays product-agnostic.
 */
export const sceneExtensions: Record<string, ComponentType<{ model: ModelDefinition }>> = {
  tent: TentSceneExtras,
};
