import { normalizeUiDesignSystem } from './designSystem';
import { normalizeDatabaseConfig } from './envConfig';
import { CURRENT_PROJECT_SCHEMA_VERSION } from './projectStructure';
import type { VcmProject } from './types';

export function migrateProjectToLatest(project: VcmProject): VcmProject {
  const uiDesignSystem = normalizeUiDesignSystem(
    project.prd.uiDesignSystem,
    project.prd.visualTheme,
  );
  const databaseConfig = normalizeDatabaseConfig(
    project.prd.databaseConfig,
    project.prd.projectName,
  );

  return {
    ...project,
    version: CURRENT_PROJECT_SCHEMA_VERSION,
    prd: {
      ...project.prd,
      visualTheme: {
        primaryColor: uiDesignSystem.primaryColor,
        style: project.prd.visualTheme.style || 'Modern Minimalist',
        mode: uiDesignSystem.mode,
        notes: uiDesignSystem.notes,
      },
      uiDesignSystem,
      databaseConfig,
    },
  };
}
