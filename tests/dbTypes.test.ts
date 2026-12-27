import { afterEach, describe, expect, it } from 'vitest';
import { sanitizeLoadedProject } from '../electron/projectFs';
import {
  captureDbSchemaSnapshot,
  computePendingDbMigration,
  diffDbSchemas,
} from '../src/shared/dbMigrations';
import {
  DATABASE_ID_TYPE_OPTIONS,
  createDefaultPasswordHashConfig,
  evaluatePasswordHashStrength,
  formatColumnTypeShortLabel,
  formatPasswordHashParamsSummary,
  getEffectiveColumnFlags,
  getPrismaColumnTypeHint,
  getPrismaIdDefinition,
  getTableTargetColumns,
  normalizeDatabaseColumn,
  sanitizeMaxLength,
  sanitizePasswordHashConfig,
} from '../src/shared/dbTypes';
import { generateSchemaMarkdown } from '../src/shared/generators';
import { diffProjectHistoryEvents } from '../src/shared/projectHistory';
import { NEXTJS_PRISMA_PRESET } from '../src/shared/stackMode';
import type { DatabaseNodeData, DatabaseRelationEdge, VcmNode, VcmProject } from '../src/shared/types';
import { useProjectStore } from '../src/store/useProjectStore';

function makeBaseDbProject(engine: 'postgresql' | 'mysql' | 'sqlite' = 'postgresql'): VcmProject {
  return {
    version: 2,
    createdAt: '2026-12-24T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
    prd: {
      projectName: 'DbDetailTest',
      description: 'Test detailed DB schema features',
      language: 'id',
      techStackPreset: NEXTJS_PRISMA_PRESET,
      techStackCustom: '',
      useDocker: false,
      visualTheme: { primaryColor: '#2563eb', style: 'Modern', mode: 'light', notes: '' },
      roles: [],
      databaseConfig: {
        engine,
        host: 'localhost',
        port: '5432',
        databaseName: 'test_db',
        username: 'secret_user',
        password: 'SecretPassword!',
        ssl: false,
        sqlitePath: './dev.db',
      },
    },
    nodes: [
      {
        id: 'db_user',
        type: 'database',
        position: { x: 1200, y: 100 },
        data: {
          kind: 'database',
          name: 'user',
          description: 'Pengguna',
          idType: 'uuid',
          columns: [
            { id: 'c_email', name: 'email', type: 'text', required: true, isUnique: true, notes: '' },
            { id: 'c_code', name: 'code', type: 'text', required: true, isUnique: true, notes: '' },
          ],
        },
      },
      {
        id: 'db_orders',
        type: 'database',
        position: { x: 1200, y: 380 },
        data: {
          kind: 'database',
          name: 'orders',
          description: 'Pesanan',
          idType: 'int8',
          columns: [
            { id: 'c_user_id', name: 'user_id', type: 'uuid', required: true, notes: '' },
          ],
        },
      },
    ],
    edges: [],
  };
}

afterEach(() => {
  useProjectStore.setState({
    folderPath: null,
    project: null,
    selectedNodeId: null,
    selectedEdgeId: null,
    syncStatus: 'idle',
    syncError: null,
    syncErrorCode: null,
  });
});

describe('dbTypes helpers', () => {
  it('auto-enforces required and unique whenever isPrimaryKey is enabled', () => {
    const flags = getEffectiveColumnFlags({
      required: false,
      isPrimaryKey: true,
      isUnique: false,
      isIndexed: false,
    });
    expect(flags).toEqual({
      isPrimaryKey: true,
      required: true,
      isUnique: true,
      isIndexed: false,
    });

    const normalized = normalizeDatabaseColumn({
      id: 'col_1',
      name: 'sku',
      type: 'text',
      required: false,
      isPrimaryKey: true,
      isUnique: false,
      defaultValue: '  GEN  ',
      notes: '',
    });
    expect(normalized.required).toBe(true);
    expect(normalized.isPrimaryKey).toBe(true);
    expect(normalized.isUnique).toBe(true);
    expect(normalized.defaultValue).toBe('GEN');
  });

  it('produces engine-aware Prisma ID definitions for all supported idTypes', () => {
    expect(DATABASE_ID_TYPE_OPTIONS.map((o) => o.value)).toEqual([
      'uuid',
      'cuid',
      'ulid',
      'int4',
      'int8',
      'uint4',
      'uint8',
    ]);

    expect(getPrismaIdDefinition('uuid', 'postgresql').prismaLine).toContain('@db.Uuid');
    expect(getPrismaIdDefinition('uuid', 'sqlite').prismaLine).not.toContain('@db.Uuid');
    expect(getPrismaIdDefinition('uuid', 'mysql').prismaLine).toContain('@db.Char(36)');

    expect(getPrismaIdDefinition('uint4', 'mysql').prismaLine).toContain('@db.UnsignedInt');
    expect(getPrismaIdDefinition('uint4', 'postgresql').prismaLine).not.toContain('@db.UnsignedInt');
    expect(getPrismaIdDefinition('uint4', 'postgresql').noteId).toContain('CHECK (id >= 0)');

    expect(getPrismaIdDefinition('uint8', 'mysql').prismaLine).toContain('@db.UnsignedBigInt');
    expect(getPrismaIdDefinition('uint8', 'sqlite').technical).toContain('CHECK id >= 0');

    expect(getPrismaColumnTypeHint('json', 'postgresql')).toContain('JsonB');
    expect(getPrismaColumnTypeHint('uint4', 'mysql')).toContain('@db.UnsignedInt');

    expect(sanitizeMaxLength(64)).toBe(64);
    expect(sanitizeMaxLength(0)).toBeUndefined();
    expect(sanitizeMaxLength(999_999)).toBe(65_535);
    expect(getPrismaColumnTypeHint('text', 'postgresql', 64)).toBe('String @db.VarChar(64)');
    expect(getPrismaColumnTypeHint('text', 'mysql', 120)).toBe('String @db.VarChar(120)');
    expect(getPrismaColumnTypeHint('text', 'sqlite', 64)).toContain('max 64 chars');
    expect(formatColumnTypeShortLabel({ type: 'text', maxLength: 64 })).toBe('Teks(64)');
    expect(formatColumnTypeShortLabel({ type: 'int4', maxLength: 64 })).toBe('int4');

    const switchedToInt = normalizeDatabaseColumn({
      id: 'col_2',
      name: 'count',
      type: 'int4',
      maxLength: 64,
      required: true,
      notes: '',
    });
    expect(switchedToInt.maxLength).toBeUndefined();
  });

  it('supports password_hash defaults, sanitization, strength evaluation, and formatting', () => {
    const argon = createDefaultPasswordHashConfig('argon2id');
    expect(argon).toMatchObject({
      algorithm: 'argon2id',
      useRandomSalt: true,
      saltBytes: 16,
      memoryCostKiB: 65536,
      timeCost: 3,
      parallelism: 1,
      hashLength: 32,
      usePepper: false,
    });
    expect(evaluatePasswordHashStrength(argon).level).toBe('strong');
    expect(
      evaluatePasswordHashStrength({ ...argon, memoryCostKiB: 16384, timeCost: 1 }).level,
    ).toBe('moderate');

    const bcryptStrong = createDefaultPasswordHashConfig('bcrypt');
    expect(bcryptStrong.costFactor).toBe(12);
    expect(evaluatePasswordHashStrength(bcryptStrong).level).toBe('strong');
    expect(evaluatePasswordHashStrength({ algorithm: 'bcrypt', costFactor: 10 }).level).toBe(
      'moderate',
    );
    expect(evaluatePasswordHashStrength({ algorithm: 'bcrypt', costFactor: 8 }).level).toBe('weak');
    expect(formatColumnTypeShortLabel({ type: 'password_hash', passwordHash: bcryptStrong })).toBe(
      'Hash·Bcrypt(12)',
    );

    expect(evaluatePasswordHashStrength({ algorithm: 'scrypt', scryptN: 32768 }).level).toBe(
      'strong',
    );
    expect(evaluatePasswordHashStrength({ algorithm: 'scrypt', scryptN: 4096 }).level).toBe('weak');
    expect(
      evaluatePasswordHashStrength({ algorithm: 'pbkdf2_sha256', iterations: 600000 }).level,
    ).toBe('strong');
    expect(
      evaluatePasswordHashStrength({ algorithm: 'pbkdf2_sha256', iterations: 50000 }).level,
    ).toBe('weak');

    expect(
      evaluatePasswordHashStrength({ algorithm: 'sha256', useRandomSalt: true, saltBytes: 16 })
        .level,
    ).toBe('weak');
    expect(evaluatePasswordHashStrength({ algorithm: 'sha256', useRandomSalt: false }).level).toBe(
      'insecure',
    );
    expect(evaluatePasswordHashStrength({ algorithm: 'md5', useRandomSalt: false }).level).toBe(
      'insecure',
    );

    // Sanitization clamps bounds, strips unrelated fields, and falls back on invalid algorithm
    const sanitizedBcrypt = sanitizePasswordHashConfig({
      algorithm: 'bcrypt',
      costFactor: 99,
      memoryCostKiB: 65536,
      useRandomSalt: false,
      usePepper: true,
    });
    expect(sanitizedBcrypt).toEqual({
      algorithm: 'bcrypt',
      useRandomSalt: true,
      saltBytes: 16,
      costFactor: 16,
      usePepper: true,
    });
    expect(sanitizePasswordHashConfig({ algorithm: 'not_valid' }).algorithm).toBe('argon2id');
    expect(
      formatPasswordHashParamsSummary({ algorithm: 'md5', useRandomSalt: false }),
    ).toContain('INSECURE');
    expect(getPrismaColumnTypeHint('password_hash', 'postgresql')).toBe('String @db.VarChar(255)');
    expect(getPrismaColumnTypeHint('password_hash', 'sqlite')).toBe('String (password hash)');

    const normalizedCol = normalizeDatabaseColumn({
      id: 'c_pw',
      name: 'password',
      type: 'password_hash',
      maxLength: 64,
      passwordHash: { algorithm: 'bcrypt', costFactor: 12 },
      required: true,
      notes: '',
    });
    expect(normalizedCol.maxLength).toBeUndefined();
    expect(normalizedCol.passwordHash?.algorithm).toBe('bcrypt');
  });

  it('always lists id first as PK target column followed by unique/custom columns', () => {
    const db = makeBaseDbProject().nodes[0] as VcmNode<DatabaseNodeData>;
    const targets = getTableTargetColumns(db.data);
    expect(targets[0]).toEqual({ name: 'id', isPrimaryKey: true, isUnique: true });
    expect(targets[1]).toEqual({ name: 'email', isPrimaryKey: false, isUnique: true });
  });
});

describe('sanitization, SCHEMA.md, history, and migration diffs', () => {
  it('sanitizes detailed idType, constraints, foreignKey, and relation edge fields', () => {
    const raw = {
      ...makeBaseDbProject(),
      nodes: [
        {
          id: 'db_user',
          type: 'database',
          position: { x: 0, y: 0 },
          data: {
            kind: 'database',
            name: 'user',
            description: '',
            idType: 'uint4',
            columns: [
              {
                id: 'c1',
                name: 'email',
                type: 'text',
                maxLength: 120,
                required: true,
                isPrimaryKey: true,
                isUnique: false,
                isIndexed: true,
                defaultValue: '  guest@local  ',
                foreignKey: {
                  targetTableId: 'db_org',
                  targetColumn: '',
                  cardinality: 'one_to_many',
                  onDelete: 'cascade',
                },
                notes: 'test',
              },
              {
                id: 'c2',
                name: 'payload',
                type: 'json',
                maxLength: 64,
                required: false,
                notes: '',
              },
              {
                id: 'c3',
                name: 'bad_type',
                type: 'not_real',
                required: false,
                notes: '',
              },
            ],
          },
        },
      ],
      edges: [
        {
          id: 'e1',
          source: 'db_org',
          target: 'db_user',
          kind: 'database_relation',
          cardinality: 'one_to_many',
          sourceColumn: 'id',
          targetColumn: 'org_id',
          onDelete: 'set_null',
          originColumnId: 'c1',
        },
      ],
    };

    const sanitized = sanitizeLoadedProject(raw);
    expect(sanitized).not.toBeNull();
    const db = sanitized!.nodes[0] as VcmNode<DatabaseNodeData>;
    expect(db.data.idType).toBe('uint4');
    expect(db.data.columns[0].isPrimaryKey).toBe(true);
    expect(db.data.columns[0].isUnique).toBe(true);
    expect(db.data.columns[0].required).toBe(true);
    expect(db.data.columns[0].isIndexed).toBe(true);
    expect(db.data.columns[0].defaultValue).toBe('guest@local');
    expect(db.data.columns[0].maxLength).toBe(120);
    expect(db.data.columns[0].foreignKey).toEqual({
      targetTableId: 'db_org',
      targetColumn: 'id',
      cardinality: 'one_to_many',
      onDelete: 'cascade',
    });
    expect(db.data.columns[1].type).toBe('json');
    expect(db.data.columns[1].maxLength).toBeUndefined();
    expect(db.data.columns[2].type).toBe('text');

    const edge = sanitized!.edges[0] as DatabaseRelationEdge;
    expect(edge.sourceColumn).toBe('id');
    expect(edge.targetColumn).toBe('org_id');
    expect(edge.onDelete).toBe('set_null');
    expect(edge.originColumnId).toBe('c1');
  });

  it('generates detailed SCHEMA.md with idType, constraints, and FK relation details', () => {
    const base = makeBaseDbProject('postgresql');
    const orders = base.nodes[1] as VcmNode<DatabaseNodeData>;
    orders.data.columns.push({
      id: 'c_code',
      name: 'invoice_code',
      type: 'text',
      maxLength: 64,
      required: true,
      notes: '',
    });
    orders.data.columns[0].foreignKey = {
      targetTableId: 'db_user',
      targetColumn: 'id',
      cardinality: 'one_to_many',
      onDelete: 'cascade',
    };
    orders.data.columns[0].isIndexed = true;
    base.edges.push({
      id: 'rel1',
      source: 'db_user',
      target: 'db_orders',
      kind: 'database_relation',
      cardinality: 'one_to_many',
      sourceColumn: 'id',
      targetColumn: 'user_id',
      onDelete: 'cascade',
      originColumnId: 'c_user_id',
    });

    const md = generateSchemaMarkdown(base);
    expect(md).toContain('`id` *(auto)*');
    expect(md).toContain('id BigInt @id @default(autoincrement())');
    expect(md).toContain('Teks (max 64)');
    expect(md).toContain('`String @db.VarChar(64)`');
    expect(md).toContain('MAX 64');
    expect(md).toContain('FK -> user.id (1:N, onDelete: Cascade)');
    expect(md).toContain('`user.id` -> `orders.user_id`');
    expect(md).toContain('UNIQUE');
    expect(md).toContain('INDEX');
  });

  it('treats legacy snapshots without idType or constraint flags as in sync, and flags real changes', () => {
    const base = makeBaseDbProject('postgresql');
    const user = base.nodes[0] as VcmNode<DatabaseNodeData>;
    user.data.idType = undefined;
    user.data.columns = [
      { id: 'c_email', name: 'email', type: 'text', required: true, notes: '' },
    ];
    const legacySnapshot = {
      tables: [
        {
          id: 'db_user',
          name: 'user',
          columns: [{ name: 'email', type: 'text' as const, required: true }],
        },
        {
          id: 'db_orders',
          name: 'orders',
          columns: [{ name: 'user_id', type: 'uuid' as const, required: true }],
        },
      ],
      relations: [],
    };
    const nextSnapshot = captureDbSchemaSnapshot(base);
    // db_orders has idType: 'int8' so diff must detect PK change as destructive
    const diff = diffDbSchemas(legacySnapshot, nextSnapshot, 'id', 1);
    expect(diff.hasChanges).toBe(true);
    expect(diff.hasDestructiveChanges).toBe(true);
    expect(diff.changes.some((c) => c.label.includes('int8'))).toBe(true);

    // Changing only constraint on same column logs history event
    const withUq = structuredClone(base);
    (withUq.nodes[0] as VcmNode<DatabaseNodeData>).data.columns[0].isUnique = true;
    const events = diffProjectHistoryEvents(base, withUq, '2026-12-24T01:00:00Z');
    expect(events.some((e) => e.type === 'database.columns_updated')).toBe(true);

    const pending = computePendingDbMigration({
      ...base,
      dbMigrations: [
        {
          id: 'M001',
          name: 'init_schema',
          status: 'applied',
          appliedAt: '2026-12-24T00:00:00Z',
          summary: 'init',
          snapshot: captureDbSchemaSnapshot(base),
        },
      ],
    });
    expect(pending.hasChanges).toBe(false);
  });

  it('classifies widening text maxLength as safe and shrinking as destructive in migrations', () => {
    const base = makeBaseDbProject('postgresql');
    const user = base.nodes[0] as VcmNode<DatabaseNodeData>;
    user.data.columns[0].maxLength = 64;
    const snap64 = captureDbSchemaSnapshot(base);

    const widened = structuredClone(base);
    (widened.nodes[0] as VcmNode<DatabaseNodeData>).data.columns[0].maxLength = 255;
    const widenDiff = diffDbSchemas(snap64, captureDbSchemaSnapshot(widened), 'id', 1);
    expect(widenDiff.hasChanges).toBe(true);
    expect(widenDiff.hasDestructiveChanges).toBe(false);
    expect(widenDiff.changes[0].label).toContain('text(64)');
    expect(widenDiff.changes[0].label).toContain('text(255)');

    const shrunk = structuredClone(base);
    (shrunk.nodes[0] as VcmNode<DatabaseNodeData>).data.columns[0].maxLength = 32;
    const shrinkDiff = diffDbSchemas(snap64, captureDbSchemaSnapshot(shrunk), 'id', 1);
    expect(shrinkDiff.hasChanges).toBe(true);
    expect(shrinkDiff.hasDestructiveChanges).toBe(true);
    expect(shrinkDiff.changes[0].label).toContain('text(32)');
  });

  it('persists password_hash through sanitization, SCHEMA.md, migration diff, and history', () => {
    const base = makeBaseDbProject('postgresql');
    const user = base.nodes[0] as VcmNode<DatabaseNodeData>;
    user.data.columns.push({
      id: 'c_pw',
      name: 'password_hash',
      type: 'password_hash',
      passwordHash: {
        algorithm: 'argon2id',
        memoryCostKiB: 65536,
        timeCost: 3,
        parallelism: 1,
        saltBytes: 16,
        hashLength: 32,
        usePepper: true,
      },
      required: true,
      notes: '',
    });

    const sanitized = sanitizeLoadedProject(base)!;
    const sanitizedPw = (sanitized.nodes[0] as VcmNode<DatabaseNodeData>).data.columns.find(
      (c) => c.id === 'c_pw',
    )!;
    expect(sanitizedPw.type).toBe('password_hash');
    expect(sanitizedPw.passwordHash).toMatchObject({
      algorithm: 'argon2id',
      memoryCostKiB: 65536,
      usePepper: true,
    });

    const md = generateSchemaMarkdown(sanitized);
    expect(md).toContain('Password Hash (argon2id)');
    expect(md).toContain('`String @db.VarChar(255)`');
    expect(md).toContain('PASSWORD_PEPPER');
    expect(md).toContain('[STRONG]');

    const snapBefore = captureDbSchemaSnapshot(sanitized);
    const updated = structuredClone(sanitized);
    const updatedPw = (updated.nodes[0] as VcmNode<DatabaseNodeData>).data.columns.find(
      (c) => c.id === 'c_pw',
    )!;
    updatedPw.passwordHash = { algorithm: 'md5', useRandomSalt: false };

    const mdWeak = generateSchemaMarkdown(updated);
    expect(mdWeak).toContain('PERINGATAN [Sangat Lemah (Tidak Aman)]');

    const diff = diffDbSchemas(snapBefore, captureDbSchemaSnapshot(updated), 'id', 1);
    expect(diff.hasChanges).toBe(true);
    expect(diff.hasDestructiveChanges).toBe(false);
    expect(diff.changes[0].label).toContain('hash:');
    expect(diff.changes[0].label).toContain('md5');

    const events = diffProjectHistoryEvents(sanitized, updated, '2026-12-27T09:00:00Z');
    expect(events.some((e) => e.type === 'database.columns_updated')).toBe(true);
  });
});

describe('useProjectStore two-way FK and canvas edge sync', () => {
  it('creates, updates, supports multiple FKs to same table, renames, syncs back from edge, and cleans up on delete', async () => {
    const project = makeBaseDbProject('postgresql');
    useProjectStore.setState({ project, folderPath: null });

    const store = useProjectStore.getState();

    // 1. Draw a manual edge between user and orders first
    const conn = store.connectNodes('db_user', 'db_orders');
    expect(conn.ok).toBe(true);
    expect(useProjectStore.getState().project!.edges).toHaveLength(1);

    // 2. Setting FK on orders.user_id adopts the unowned manual edge cleanly
    const ordersBefore = useProjectStore.getState().project!.nodes[1] as VcmNode<DatabaseNodeData>;
    store.updateDatabaseData('db_orders', {
      columns: [
        {
          ...ordersBefore.data.columns[0],
          foreignKey: {
            targetTableId: 'db_user',
            targetColumn: 'id',
            cardinality: 'one_to_many',
            onDelete: 'cascade',
          },
        },
      ],
    });
    let state = useProjectStore.getState().project!;
    expect(state.edges).toHaveLength(1);
    let edge = state.edges[0] as DatabaseRelationEdge;
    expect(edge.source).toBe('db_user');
    expect(edge.target).toBe('db_orders');
    expect(edge.sourceColumn).toBe('id');
    expect(edge.targetColumn).toBe('user_id');
    expect(edge.onDelete).toBe('cascade');
    expect(edge.originColumnId).toBe('c_user_id');

    // 3. Adding a second FK column on orders pointing to user.code creates a SECOND edge
    const ordersNow = state.nodes[1] as VcmNode<DatabaseNodeData>;
    store.updateDatabaseData('db_orders', {
      columns: [
        ...ordersNow.data.columns,
        {
          id: 'c_approver',
          name: 'approver_code',
          type: 'text',
          required: false,
          notes: '',
          foreignKey: {
            targetTableId: 'db_user',
            targetColumn: 'code',
            cardinality: 'one_to_one',
            onDelete: 'set_null',
          },
        },
      ],
    });
    state = useProjectStore.getState().project!;
    expect(state.edges).toHaveLength(2);

    // 4. Renaming user.code -> user.staff_code updates FK column AND edge.sourceColumn
    const userNow = state.nodes[0] as VcmNode<DatabaseNodeData>;
    store.updateDatabaseData('db_user', {
      columns: userNow.data.columns.map((c) => (c.id === 'c_code' ? { ...c, name: 'staff_code' } : c)),
    });
    state = useProjectStore.getState().project!;
    const approverEdge = state.edges.find(
      (e): e is DatabaseRelationEdge => e.kind === 'database_relation' && e.originColumnId === 'c_approver',
    )!;
    expect(approverEdge.sourceColumn).toBe('staff_code');
    const ordersAfterRename = state.nodes[1] as VcmNode<DatabaseNodeData>;
    expect(ordersAfterRename.data.columns.find((c) => c.id === 'c_approver')?.foreignKey?.targetColumn).toBe(
      'staff_code',
    );

    // 5. Updating relation edge syncs back to FK column, and swapDirection is ignored for FK-owned edges
    store.updateDbRelation(approverEdge.id, {
      cardinality: 'many_to_many',
      onDelete: 'restrict',
      swapDirection: true,
    });
    state = useProjectStore.getState().project!;
    const approverEdgeAfter = state.edges.find((e) => e.id === approverEdge.id) as DatabaseRelationEdge;
    expect(approverEdgeAfter.source).toBe('db_user');
    expect(approverEdgeAfter.target).toBe('db_orders');
    expect(approverEdgeAfter.cardinality).toBe('many_to_many');
    expect(approverEdgeAfter.onDelete).toBe('restrict');
    const ordersSynced = state.nodes[1] as VcmNode<DatabaseNodeData>;
    expect(ordersSynced.data.columns.find((c) => c.id === 'c_approver')?.foreignKey).toMatchObject({
      cardinality: 'many_to_many',
      onDelete: 'restrict',
    });

    // 6. Deleting an FK-owned edge clears foreignKey on its column
    store.deleteEdge(approverEdge.id);
    state = useProjectStore.getState().project!;
    expect(state.edges).toHaveLength(1);
    expect(
      (state.nodes[1] as VcmNode<DatabaseNodeData>).data.columns.find((c) => c.id === 'c_approver')
        ?.foreignKey,
    ).toBeUndefined();

    // 7. Deleting target table user removes remaining edge and clears dangling FK on orders.user_id
    await store.deleteNode('db_user');
    state = useProjectStore.getState().project!;
    expect(state.edges).toHaveLength(0);
    const remainingOrders = state.nodes[0] as VcmNode<DatabaseNodeData>;
    expect(remainingOrders.data.columns.find((c) => c.id === 'c_user_id')?.foreignKey).toBeUndefined();
  });
});
