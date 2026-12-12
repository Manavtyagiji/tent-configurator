import type { ComponentType } from 'react';
import type { ModelDefinition } from '../core/types';
import { TentSceneExtras } from './tent/TentSceneExtras';

export const sceneExtensions: Record<string, ComponentType<{ model: ModelDefinition }>> = {
  tent: TentSceneExtras,
};
