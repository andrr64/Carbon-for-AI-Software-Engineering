export type ProjectLanguage = 'id' | 'en';

export type CrudOperation = 'create' | 'read' | 'update' | 'delete';

export type SliceStatus = 'todo' | 'in_progress' | 'done';

export type DbCardinality = 'one_to_one' | 'one_to_many' | 'many_to_many';

export type DatabaseIdType =
  | 'uuid'
  | 'cuid'
  | 'ulid'
  | 'int4'
  | 'int8'
  | 'uint4'
  | 'uint8';

export type DbOnDeleteAction = 'restrict' | 'cascade' | 'set_null' | 'no_action';

export type ColumnType =
  | 'text'
  | 'password_hash'
  | 'number'
  | 'int4'
  | 'int8'
  | 'uint4'
  | 'uint8'
  | 'decimal'
  | 'uuid'
  | 'datetime'
  | 'boolean'
  | 'enum'
  | 'json'
  | 'file_url';

export type PasswordHashAlgorithm =
  | 'argon2id'
  | 'argon2i'
  | 'bcrypt'
  | 'scrypt'
  | 'pbkdf2_sha256'
  | 'sha256'
  | 'md5';

export type PasswordHashStrength = 'strong' | 'moderate' | 'weak' | 'insecure';

export interface PasswordHashConfig {
  algorithm: PasswordHashAlgorithm;
  useRandomSalt?: boolean;
  saltBytes?: number;
  memoryCostKiB?: number;
  timeCost?: number;
  parallelism?: number;
  hashLength?: number;
  costFactor?: number;
  scryptN?: number;
  scryptR?: number;
  scryptP?: number;
  iterations?: number;
  usePepper?: boolean;
}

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

export type PageContextNavType =
  | 'none'
  | 'sidebar'
  | 'navbar'
  | 'bottom_navbar'
  | 'sidebar_navbar';

export type PageContextNavItemKind = 'page' | 'modal' | 'link' | 'action';

export interface PageContextNavItem {
  id: string;
  label: string;
  kind: PageContextNavItemKind;
  targetPageId?: string;
  targetUrl?: string;
  description?: string;
}

export interface PageContextNavigation {
  type: PageContextNavType;
  description: string;
  items: PageContextNavItem[];
}

export type PageNavigation = PageContextNavigation;

export type NodeSyncStatus = 'pending' | 'synced';

export interface PageContextNodeData {
  kind: 'page_context';
  name: string;
  routePrefix?: string;
  description: string;
  color: string;
  defaultAccess?: AccessControl;
  navigation?: PageContextNavigation;
  syncStatus?: NodeSyncStatus;
}

export type PageContentMode = 'description' | 'sections';

export interface PageNodeData {
  kind: 'page';
  name: string;
  slugCode: string;
  pageContextId?: string | null;
  parentPageId?: string | null;
  routePath?: string;
  contentMode?: PageContentMode;
  description: string;
  sections?: PageSection[];
  navigation?: PageContextNavigation;
  access: AccessControl;
  images: PageDesignImage[];
  syncStatus?: NodeSyncStatus;
}

export interface BoundedContextNodeData {
  kind: 'bounded_context';
  name: string;
  routePrefix?: string;
  description: string;
  color: string;
  defaultAccess?: AccessControl;
  syncStatus?: NodeSyncStatus;
}

export type EndpointParamLocation = 'body' | 'path' | 'query';
export type EndpointParamType = 'string' | 'number' | 'boolean';

export type EndpointPaginationStyle = 'offset' | 'cursor';

export interface EndpointPaginationConfig {
  enabled: boolean;
  style: EndpointPaginationStyle;
  defaultLimit: number;
  maxLimit: number;
}

export interface EndpointParam {
  id: string;
  name: string;
  in: EndpointParamLocation;
  type: EndpointParamType;
  required: boolean;
  example: string;
}

export interface EndpointNodeData {
  kind: 'endpoint';
  name: string;
  boundedContextId: string | null;
  parentEndpointId?: string | null;
  routePath?: string;
  crud: CrudOperation[];
  access: AccessControl;
  description: string;
  validationRules: string;
  expectedResult: string;
  params?: EndpointParam[];
  pagination?: EndpointPaginationConfig;
  syncStatus?: NodeSyncStatus;
}

export interface DatabaseForeignKeyRef {
  targetTableId: string;
  targetColumn: string;
  cardinality: DbCardinality;
  onDelete: DbOnDeleteAction;
}

export interface DatabaseColumn {
  id: string;
  name: string;
  type: ColumnType;
  maxLength?: number;
  passwordHash?: PasswordHashConfig;
  required: boolean;
  isPrimaryKey?: boolean;
  isUnique?: boolean;
  isIndexed?: boolean;
  defaultValue?: string;
  foreignKey?: DatabaseForeignKeyRef;
  notes: string;
}

export interface DatabaseNodeData {
  kind: 'database';
  name: string;
  description: string;
  idType?: DatabaseIdType;
  columns: DatabaseColumn[];
}

export type VcmNodeData =
  | PageNodeData
  | PageContextNodeData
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
  : T extends PageContextNodeData
    ? BaseVcmNode<PageContextNodeData>
    : T extends BoundedContextNodeData
      ? BaseVcmNode<BoundedContextNodeData>
      : T extends EndpointNodeData
        ? BaseVcmNode<EndpointNodeData>
        : T extends DatabaseNodeData
          ? BaseVcmNode<DatabaseNodeData>
          : never;

export type VcmEdgeKind =
  | 'page_to_page'
  | 'page_to_page_context'
  | 'page_to_endpoint'
  | 'page_to_context'
  | 'endpoint_to_endpoint'
  | 'database_relation';

export interface PageToPageEdge {
  id: string;
  source: string;
  target: string;
  kind: 'page_to_page';
  label?: string;
  isChildRoute?: boolean;
}

export interface EndpointToEndpointEdge {
  id: string;
  source: string;
  target: string;
  kind: 'endpoint_to_endpoint';
  label?: string;
}

export interface PageToPageContextEdge {
  id: string;
  source: string;
  target: string;
  kind: 'page_to_page_context';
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
  sourceColumn?: string;
  targetColumn?: string;
  onDelete?: DbOnDeleteAction;
  originColumnId?: string;
}

export type VcmEdge =
  | PageToPageEdge
  | PageToPageContextEdge
  | PageToEndpointEdge
  | PageToContextEdge
  | EndpointToEndpointEdge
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

export interface DbSchemaColumnSnapshot {
  name: string;
  type: ColumnType;
  maxLength?: number;
  passwordHash?: PasswordHashConfig;
  required: boolean;
  isPrimaryKey?: boolean;
  isUnique?: boolean;
  isIndexed?: boolean;
  defaultValue?: string;
  foreignKeyTarget?: string;
  onDelete?: DbOnDeleteAction;
}

export interface DbSchemaTableSnapshot {
  id: string;
  name: string;
  idType?: DatabaseIdType;
  columns: DbSchemaColumnSnapshot[];
}

export interface DbSchemaRelationSnapshot {
  sourceTable: string;
  targetTable: string;
  cardinality: DbCardinality;
  sourceColumn?: string;
  targetColumn?: string;
  onDelete?: DbOnDeleteAction;
}

export interface DbSchemaSnapshot {
  tables: DbSchemaTableSnapshot[];
  relations: DbSchemaRelationSnapshot[];
}

export interface DbMigrationRecord {
  id: string;
  name: string;
  status: 'applied';
  appliedAt: string;
  summary: string;
  prismaFolder?: string;
  snapshot: DbSchemaSnapshot;
}

export type HistoryCategory = 'lifecycle' | 'structure' | 'migration' | 'access' | 'design';

export interface ProjectHistoryEntry {
  id: string;
  ts: string;
  category: HistoryCategory;
  type: string;
  summary: string;
}

export type NotifierLoadingStyle = 'spinner' | 'progress_bar' | 'top_bar' | 'skeleton_and_bar';
export type NotifierPosition = 'top-right' | 'top-center' | 'bottom-right' | 'bottom-center';

export interface BrowserNotifierConfig {
  enabled: boolean;
  position: NotifierPosition;
  loadingStyle: NotifierLoadingStyle;
  showSuccessToast: boolean;
  showErrorToast: boolean;
  showProgressBarForMutations: boolean;
  preventDoubleSubmit: boolean;
  autoDismissMs: number;
  customDesignNotes: string;
}

export type AuthSessionStrategy = 'http_only_cookie' | 'bearer_header';

export interface AuthRoleRedirectRule {
  roleId: string;
  targetPageId: string;
}

export interface BrowserAuthGateConfig {
  enabled: boolean;
  loginPageId: string | null;
  unauthorizedPageId: string | null;
  defaultAfterLoginPageId: string | null;
  roleRedirects: AuthRoleRedirectRule[];
  redirectAuthenticatedFromGate: boolean;
  preserveReturnUrl: boolean;
  sessionEndpointId: string | null;
  sessionStrategy: AuthSessionStrategy;
  customNotes: string;
}

export interface BrowserSystemConfig {
  notifier: BrowserNotifierConfig;
  authGate: BrowserAuthGateConfig;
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
  dbMigrations?: DbMigrationRecord[];
  browserSystem?: BrowserSystemConfig;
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

export type GitFileStatusKind =
  | 'modified'
  | 'added'
  | 'deleted'
  | 'renamed'
  | 'untracked'
  | 'conflicted';

export type GitConflictCode = 'UU' | 'AA' | 'DD' | 'AU' | 'UA' | 'DU' | 'UD';

export interface GitFileChange {
  path: string;
  oldPath?: string;
  status: GitFileStatusKind;
  conflictCode?: GitConflictCode;
  staged: boolean;
  isCarbonMeta: boolean;
  isSensitive: boolean;
}

export interface GitBranchInfo {
  name: string;
  isCurrent: boolean;
}

export interface GitStashEntry {
  index: number;
  ref: string;
  message: string;
  date: string;
}

export interface GitSecretFinding {
  path: string;
  line: number;
  rule: string;
}

export interface GitCommitEntry {
  hash: string;
  shortHash: string;
  author: string;
  date: string;
  message: string;
  isHead: boolean;
  isUnpushed: boolean;
}

export interface GitRepoStatus {
  installed: boolean;
  gitVersion?: string;
  isRepo: boolean;
  isNestedInParentRepo: boolean;
  topLevel?: string;
  branch: string;
  isDetached: boolean;
  hasUnbornHead: boolean;
  hasConflicts: boolean;
  inMerge: boolean;
  inRebase: boolean;
  stashCount: number;
  branches: string[];
  remoteName?: string;
  remoteUrl?: string;
  ahead: number;
  behind: number;
  userName?: string;
  userEmail?: string;
  changes: GitFileChange[];
  error?: string;
}

export type GitActionErrorCode =
  | 'GIT_MISSING'
  | 'NOT_REPO'
  | 'NESTED_REPO'
  | 'SENSITIVE_FILE'
  | 'SECRET_CONTENT'
  | 'DIRTY_WORKTREE'
  | 'CONFLICT'
  | 'HAS_CONFLICT_MARKERS'
  | 'INDEX_LOCKED'
  | 'DIVERGED'
  | 'UNRELATED_HISTORIES'
  | 'AUTH_FAILED'
  | 'NON_FAST_FORWARD'
  | 'IDENTITY_MISSING'
  | 'NO_REMOTE'
  | 'DETACHED_HEAD'
  | 'INVALID_BRANCH'
  | 'BRANCH_EXISTS'
  | 'INVALID_INPUT'
  | 'TIMEOUT'
  | 'ERROR';

export interface GitActionResult {
  ok: boolean;
  message: string;
  code?: GitActionErrorCode;
  sensitiveFiles?: string[];
  secretFindings?: GitSecretFinding[];
  shouldReloadProject?: boolean;
  newCommitHash?: string;
  switchedBranch?: string;
}

export interface GitDiffResult {
  ok: boolean;
  path: string;
  content: string;
  truncated: boolean;
  isBinary: boolean;
  error?: string;
}

export interface GitLogResult {
  ok: boolean;
  commits: GitCommitEntry[];
  hasMore: boolean;
  error?: string;
}

export type SyncProjectErrorCode = 'EXTERNAL_CHANGE' | 'INVALID_PROJECT' | 'IO_ERROR';

export interface SyncProjectResult {
  ok: boolean;
  error?: string;
  code?: SyncProjectErrorCode;
}

export type DevRunnerStatus =
  | 'idle'
  | 'starting'
  | 'running'
  | 'stopping'
  | 'stopped'
  | 'error';

export type DevLogStream = 'stdout' | 'stderr' | 'system';

export interface DevLogEntry {
  id: number;
  ts: string;
  stream: DevLogStream;
  text: string;
}

export interface DevRunnerSnapshot {
  folderPath: string | null;
  status: DevRunnerStatus;
  pid: number | null;
  exitCode: number | null;
  detectedUrl: string | null;
  errorMessage: string | null;
  logs: DevLogEntry[];
}

export interface DevActionResult {
  ok: boolean;
  message?: string;
  snapshot: DevRunnerSnapshot;
}

export interface TrackedDevProcess {
  pid: number;
  folderPath: string;
  projectName: string;
  port: number | null;
  detectedUrl: string | null;
  startedAt: string;
  managedByCurrentSession: boolean;
}

export interface AppInfo {
  name: string;
  version: string;
  description: string;
  author: string;
  license: string;
  repositoryUrl: string;
  electronVersion: string;
  nodeVersion: string;
  chromeVersion: string;
  platform: string;
}

export interface VcmApi {
  pickDirectory: () => Promise<string | null>;
  openOrInitProject: (folderPath: string) => Promise<OpenProjectResult>;
  syncProject: (
    folderPath: string,
    project: VcmProject,
    options?: { forceOverwrite?: boolean },
  ) => Promise<SyncProjectResult>;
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
  listPrismaMigrations: (folderPath: string) => Promise<string[]>;
  gitStatus: (folderPath: string) => Promise<GitRepoStatus>;
  gitInit: (folderPath: string, allowNested?: boolean) => Promise<GitActionResult>;
  gitSetIdentity: (folderPath: string, name: string, email: string) => Promise<GitActionResult>;
  gitSetRemote: (folderPath: string, url: string) => Promise<GitActionResult>;
  gitFetch: (folderPath: string) => Promise<GitActionResult>;
  gitPull: (folderPath: string, mode?: 'ff_only' | 'merge') => Promise<GitActionResult>;
  gitDiffFile: (folderPath: string, relPath: string) => Promise<GitDiffResult>;
  gitResolveConflict: (
    folderPath: string,
    relPath: string,
    resolution: 'ours' | 'theirs' | 'mark_resolved',
  ) => Promise<GitActionResult>;
  gitStageCarbonDocs: (folderPath: string) => Promise<GitActionResult>;
  gitAbortMergeOrRebase: (folderPath: string) => Promise<GitActionResult>;
  gitContinueMerge: (folderPath: string, message?: string) => Promise<GitActionResult>;
  gitRevertFiles: (folderPath: string, paths: string[]) => Promise<GitActionResult>;
  gitRevertAll: (folderPath: string) => Promise<GitActionResult>;
  gitCommit: (
    folderPath: string,
    paths: string[],
    message: string,
    description?: string,
  ) => Promise<GitActionResult>;
  gitPush: (folderPath: string) => Promise<GitActionResult>;
  gitLog: (folderPath: string, limit?: number, offset?: number) => Promise<GitLogResult>;
  gitRollbackToCommit: (folderPath: string, targetHash: string) => Promise<GitActionResult>;
  gitListBranches: (folderPath: string) => Promise<GitBranchInfo[]>;
  gitSwitchBranch: (folderPath: string, branchName: string) => Promise<GitActionResult>;
  gitCreateBranch: (folderPath: string, branchName: string) => Promise<GitActionResult>;
  gitAddToGitignore: (folderPath: string, pattern: string) => Promise<GitActionResult>;
  gitListStashes: (folderPath: string) => Promise<GitStashEntry[]>;
  gitStashPush: (folderPath: string, message?: string) => Promise<GitActionResult>;
  gitStashPop: (folderPath: string) => Promise<GitActionResult>;
  devStart: (folderPath: string) => Promise<DevActionResult>;
  devStop: (folderPath: string) => Promise<DevActionResult>;
  devRestart: (folderPath: string) => Promise<DevActionResult>;
  devGetStatus: (folderPath: string) => Promise<DevRunnerSnapshot>;
  devClearLogs: (folderPath: string) => Promise<DevRunnerSnapshot>;
  devListRunning: () => Promise<TrackedDevProcess[]>;
  devKillProcess: (pid: number) => Promise<{ ok: boolean; processes: TrackedDevProcess[] }>;
  devKillAll: () => Promise<{ ok: boolean; processes: TrackedDevProcess[] }>;
  openLocalUrl: (url: string) => Promise<{ ok: boolean; error?: string }>;
  onDevLog: (
    listener: (payload: { folderPath: string; entries: DevLogEntry[] }) => void,
  ) => () => void;
  onDevStatus: (listener: (snapshot: DevRunnerSnapshot) => void) => () => void;
  getAppInfo: () => Promise<AppInfo>;
  openRepositoryUrl: () => Promise<{ ok: boolean }>;
  onOpenAbout: (listener: () => void) => () => void;
  copyText: (text: string) => Promise<void>;
}

export type CarbonNodeType = VcmNodeType;
export type CarbonNode<T extends VcmNodeData = VcmNodeData> = VcmNode<T>;
export type CarbonEdge = VcmEdge;
export type CarbonProject = VcmProject;
export type CarbonApi = VcmApi;
