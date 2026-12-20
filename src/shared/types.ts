export type ProjectLanguage = 'id' | 'en';

export type CrudOperation = 'create' | 'read' | 'update' | 'delete';

export type SliceStatus = 'todo' | 'in_progress' | 'done';

export type DbCardinality = 'one_to_one' | 'one_to_many' | 'many_to_many';

export type ColumnType =
  | 'text'
  | 'number'
  | 'decimal'
  | 'datetime'
  | 'boolean'
  | 'enum'
  | 'file_url';

export interface AccessControl {
  visibility: 'public' | 'private';
  allRoles: boolean;
  roleIds: string[];
}

export interface ProjectRole {
  id: string;
  name: string;
  description: string;
}

export type VisualThemeMode = 'light' | 'dark' | 'both';

export type DesignTemplateId =
  | 'minimal-saas'
  | 'corporate-clean'
  | 'playful-friendly'
  | 'neo-brutalist'
  | 'glass-modern'
  | 'editorial-warm';

export type IconLibraryId =
  | 'none'
  | 'lucide'
  | 'phosphor'
  | 'heroicons'
  | 'tabler'
  | 'material-symbols';

export type IconStyleVariant = 'outline' | 'solid' | 'duotone';

export type ColorScaleLevel =
  | '50'
  | '100'
  | '200'
  | '300'
  | '400'
  | '500'
  | '600'
  | '700'
  | '800'
  | '900'
  | '950';

export type ColorScale = Record<ColorScaleLevel, string>;

export interface UiDesignSystemRule {
  templateId: DesignTemplateId;
  primaryColor: string;
  colorPresetId?: string;
  mode: VisualThemeMode;
  iconLibrary: IconLibraryId;
  iconStyle: IconStyleVariant;
  notes: string;
}

export type DatabaseEngine = 'postgresql' | 'mysql' | 'mariadb' | 'sqlite' | 'mongodb';

export interface DatabaseConfig {
  engine: DatabaseEngine;
  host: string;
  port: string;
  databaseName: string;
  username: string;
  password: string;
  ssl: boolean;
  sqlitePath: string;
}

export interface ProjectPrd {
  projectName: string;
  description: string;
  language: ProjectLanguage;
  techStackPreset: string;
  techStackCustom: string;
  useDocker?: boolean;
  visualTheme: {
    primaryColor: string;
    style: string;
    mode?: VisualThemeMode;
    notes: string;
  };
  uiDesignSystem?: UiDesignSystemRule;
  roles: ProjectRole[];
  databaseConfig?: DatabaseConfig;
}

export interface PageDesignImage {
  id: string;
  filename: string;
  order: number;
}

export type PageSectionGridColumns = 1 | 2 | 3 | 4;

export interface PageSectionGridItem {
  id: string;
  title: string;
  content: string;
}

export interface PageSectionGrid {
  columns: PageSectionGridColumns;
  items: PageSectionGridItem[];
}

export interface PageSection {
  id: string;
  title: string;
  content: string;
  grid?: PageSectionGrid;
}

export interface PageNodeData {
  kind: 'page';
  name: string;
  slugCode: string;
  description: string;
  sections?: PageSection[];
  access: AccessControl;
  images: PageDesignImage[];
}

export interface BoundedContextNodeData {
  kind: 'bounded_context';
  name: string;
  description: string;
  color: string;
}

export interface EndpointNodeData {
  kind: 'endpoint';
  name: string;
  boundedContextId: string | null;
  crud: CrudOperation[];
  access: AccessControl;
  description: string;
  validationRules: string;
  expectedResult: string;
}

export interface DatabaseColumn {
  id: string;
  name: string;
  type: ColumnType;
  required: boolean;
  notes: string;
}

export interface DatabaseNodeData {
  kind: 'database';
  name: string;
  description: string;
  columns: DatabaseColumn[];
}

export type VcmNodeData =
  | PageNodeData
  | BoundedContextNodeData
  | EndpointNodeData
  | DatabaseNodeData;

export type VcmNodeType = VcmNodeData['kind'];

export interface BaseVcmNode<T extends VcmNodeData> {
  id: string;
  type: T['kind'];
  position: { x: number; y: number };
  size?: { width: number; height: number };
  manualSize?: { width: number; height: number };
  data: T;
}

export type VcmNode<T extends VcmNodeData = VcmNodeData> = T extends PageNodeData
  ? BaseVcmNode<PageNodeData>
  : T extends BoundedContextNodeData
    ? BaseVcmNode<BoundedContextNodeData>
    : T extends EndpointNodeData
      ? BaseVcmNode<EndpointNodeData>
      : T extends DatabaseNodeData
        ? BaseVcmNode<DatabaseNodeData>
        : never;

export type VcmEdgeKind =
  | 'page_to_page'
  | 'page_to_endpoint'
  | 'page_to_context'
  | 'database_relation';

export interface PageToPageEdge {
  id: string;
  source: string;
  target: string;
  kind: 'page_to_page';
  label?: string;
}

export interface PageToEndpointEdge {
  id: string;
  source: string;
  target: string;
  kind: 'page_to_endpoint';
  status: SliceStatus;
}

export interface PageToContextEdge {
  id: string;
  source: string;
  target: string;
  kind: 'page_to_context';
  status: SliceStatus;
}

export interface DatabaseRelationEdge {
  id: string;
  source: string;
  target: string;
  kind: 'database_relation';
  cardinality: DbCardinality;
  label?: string;
}

export type VcmEdge =
  | PageToPageEdge
  | PageToEndpointEdge
  | PageToContextEdge
  | DatabaseRelationEdge;

export interface ZoneWidths {
  browser: number;
  server: number;
  database: number;
}

export interface StackMigrationState {
  fromStack: string;
  toStack: string;
  startedAt: string;
  completedStepIds: string[];
}

export type HistoryCategory = 'lifecycle' | 'structure' | 'migration' | 'access' | 'design';

export interface ProjectHistoryEntry {
  id: string;
  ts: string;
  category: HistoryCategory;
  type: string;
  summary: string;
}

export interface VcmProject {
  version: 1 | 2;
  createdAt: string;
  updatedAt: string;
  layout?: {
    zoneWidths: ZoneWidths;
    manualZoneWidths?: Partial<ZoneWidths>;
  };
  stackMigration?: StackMigrationState;
  prd: ProjectPrd;
  nodes: VcmNode[];
  edges: VcmEdge[];
}

export interface RecentProject {
  folderPath: string;
  projectName: string;
  lastOpenedAt: string;
}

export type OpenProjectResult =
  | {
      ok: true;
      folderPath: string;
      project: VcmProject;
      isNew: boolean;
    }
  | {
      ok: false;
      code: 'FOLDER_NOT_EMPTY' | 'INVALID_PROJECT' | 'CANCELLED' | 'IO_ERROR';
      message: string;
    };

export interface RoleMismatchResult {
  hasWarning: boolean;
  reason?: string;
}

export interface RenameImagePair {
  from: string;
  to: string;
}

export interface DatabasePingPayload {
  engine: DatabaseEngine;
  host: string;
  port: string;
  sqlitePath: string;
}

export interface DatabasePingResult {
  ok: boolean;
  latencyMs: number;
  message: string;
}

export interface VcmApi {
  pickDirectory: () => Promise<string | null>;
  openOrInitProject: (folderPath: string) => Promise<OpenProjectResult>;
  syncProject: (folderPath: string, project: VcmProject) => Promise<{ ok: boolean; error?: string }>;
  saveDesignImage: (
    folderPath: string,
    filename: string,
    pngBase64: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  renameDesignImages: (
    folderPath: string,
    pairs: RenameImagePair[],
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteDesignImage: (folderPath: string, filename: string) => Promise<{ ok: boolean; error?: string }>;
  readDesignImageDataUrl: (folderPath: string, filename: string) => Promise<string | null>;
  listRecentProjects: () => Promise<RecentProject[]>;
  removeRecentProject: (folderPath: string) => Promise<RecentProject[]>;
  readProjectHistory: (folderPath: string) => Promise<ProjectHistoryEntry[]>;
  pingDatabase: (
    folderPath: string,
    payload: DatabasePingPayload,
  ) => Promise<DatabasePingResult>;
  copyText: (text: string) => Promise<void>;
}

export type CarbonNodeType = VcmNodeType;
export type CarbonNode<T extends VcmNodeData = VcmNodeData> = VcmNode<T>;
export type CarbonEdge = VcmEdge;
export type CarbonProject = VcmProject;
export type CarbonApi = VcmApi;
