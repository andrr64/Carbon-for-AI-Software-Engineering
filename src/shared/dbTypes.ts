import type {
  ColumnType,
  DatabaseColumn,
  DatabaseEngine,
  DatabaseIdType,
  DatabaseNodeData,
  DbCardinality,
  DbOnDeleteAction,
  ProjectLanguage,
} from './types';

export const DEFAULT_DATABASE_ID_TYPE: DatabaseIdType = 'uuid';
export const MAX_COLUMN_TEXT_LENGTH = 65_535;

export function sanitizeMaxLength(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const rounded = Math.floor(raw);
    if (rounded >= 1) return Math.min(MAX_COLUMN_TEXT_LENGTH, rounded);
  }
  return undefined;
}

export function formatColumnTypeShortLabel(
  col: Pick<DatabaseColumn, 'type' | 'maxLength'>,
): string {
  const base = getColumnTypeOption(col.type).shortLabel;
  if (col.type === 'text' && col.maxLength) {
    return `${base}(${col.maxLength})`;
  }
  return base;
}

export interface DatabaseIdTypeOption {
  value: DatabaseIdType;
  label: string;
  shortLabel: string;
  descriptionId: string;
  descriptionEn: string;
}

export const DATABASE_ID_TYPE_OPTIONS: readonly DatabaseIdTypeOption[] = [
  {
    value: 'uuid',
    label: 'UUID (v4)',
    shortLabel: 'uuid',
    descriptionId: 'ID acak 128-bit, aman diekspos di URL & cocok untuk multi-server.',
    descriptionEn: 'Random 128-bit ID, safe to expose in URLs and distributed systems.',
  },
  {
    value: 'cuid',
    label: 'CUID',
    shortLabel: 'cuid',
    descriptionId: 'ID string tahan bentrok, ringkas, bawaan populer Prisma.',
    descriptionEn: 'Collision-resistant string ID, compact Prisma-friendly default.',
  },
  {
    value: 'ulid',
    label: 'ULID',
    shortLabel: 'ulid',
    descriptionId: 'ID string urut berdasarkan waktu (sortable) & ramah index.',
    descriptionEn: 'Time-sortable string ID that stays friendly for B-tree indexes.',
  },
  {
    value: 'int4',
    label: 'Int4 (32-bit)',
    shortLabel: 'int4',
    descriptionId: 'Angka urut auto-increment hingga ~2,1 miliar baris.',
    descriptionEn: 'Auto-increment signed 32-bit integer up to ~2.1B rows.',
  },
  {
    value: 'int8',
    label: 'Int8 / BigInt (64-bit)',
    shortLabel: 'int8',
    descriptionId: 'Angka urut 64-bit untuk tabel berskala sangat besar.',
    descriptionEn: 'Auto-increment signed 64-bit integer for high-volume tables.',
  },
  {
    value: 'uint4',
    label: 'UInt4 (Unsigned 32-bit)',
    shortLabel: 'uint4',
    descriptionId: 'Bilangan bulat non-negatif 32-bit (0 s.d. ~4,2 miliar).',
    descriptionEn: 'Unsigned non-negative 32-bit integer (0 to ~4.2B).',
  },
  {
    value: 'uint8',
    label: 'UInt8 (Unsigned 64-bit)',
    shortLabel: 'uint8',
    descriptionId: 'Bilangan bulat non-negatif 64-bit untuk kapasitas ekstrem.',
    descriptionEn: 'Unsigned non-negative 64-bit integer for extreme scale.',
  },
];

export interface ColumnTypeOption {
  value: ColumnType;
  labelId: string;
  labelEn: string;
  shortLabel: string;
  technical: string;
}

export const COLUMN_TYPE_OPTIONS: readonly ColumnTypeOption[] = [
  { value: 'text', labelId: 'Teks', labelEn: 'Text', shortLabel: 'Teks', technical: 'string / VARCHAR' },
  { value: 'number', labelId: 'Angka Bulat', labelEn: 'Integer', shortLabel: 'Angka', technical: 'integer' },
  { value: 'int4', labelId: 'Int4 (32-bit)', labelEn: 'Int4 (32-bit)', shortLabel: 'int4', technical: 'int4 / INTEGER' },
  { value: 'int8', labelId: 'Int8 / BigInt (64-bit)', labelEn: 'Int8 / BigInt (64-bit)', shortLabel: 'int8', technical: 'int8 / BIGINT' },
  { value: 'uint4', labelId: 'UInt4 (Unsigned 32-bit)', labelEn: 'UInt4 (Unsigned 32-bit)', shortLabel: 'uint4', technical: 'uint4 / UNSIGNED INT' },
  { value: 'uint8', labelId: 'UInt8 (Unsigned 64-bit)', labelEn: 'UInt8 (Unsigned 64-bit)', shortLabel: 'uint8', technical: 'uint8 / UNSIGNED BIGINT' },
  { value: 'decimal', labelId: 'Desimal / Harga', labelEn: 'Decimal / Currency', shortLabel: 'Desimal', technical: 'decimal / numeric' },
  { value: 'uuid', labelId: 'UUID', labelEn: 'UUID', shortLabel: 'uuid', technical: 'uuid / CHAR(36)' },
  { value: 'datetime', labelId: 'Tanggal & Waktu', labelEn: 'Date & Time', shortLabel: 'Tanggal', technical: 'timestamp / datetime' },
  { value: 'boolean', labelId: 'Ya / Tidak', labelEn: 'Boolean', shortLabel: 'Ya/Tidak', technical: 'boolean' },
  { value: 'enum', labelId: 'Pilihan / Status', labelEn: 'Choice / Status', shortLabel: 'Pilihan', technical: 'enum / string' },
  { value: 'json', labelId: 'JSON / Objek', labelEn: 'JSON / Object', shortLabel: 'JSON', technical: 'json / jsonb' },
  { value: 'file_url', labelId: 'File / URL', labelEn: 'File / URL', shortLabel: 'File/URL', technical: 'string (URL / path)' },
];

export const VALID_DATABASE_ID_TYPES = new Set<DatabaseIdType>([
  'uuid',
  'cuid',
  'ulid',
  'int4',
  'int8',
  'uint4',
  'uint8',
]);

export const VALID_COLUMN_TYPES = new Set<ColumnType>(COLUMN_TYPE_OPTIONS.map((item) => item.value));

export const VALID_ON_DELETE_ACTIONS = new Set<DbOnDeleteAction>([
  'restrict',
  'cascade',
  'set_null',
  'no_action',
]);

export interface OnDeleteOption {
  value: DbOnDeleteAction;
  labelId: string;
  labelEn: string;
  prismaAction: 'Restrict' | 'Cascade' | 'SetNull' | 'NoAction';
  sqlAction: 'RESTRICT' | 'CASCADE' | 'SET NULL' | 'NO ACTION';
}

export const ON_DELETE_OPTIONS: readonly OnDeleteOption[] = [
  { value: 'restrict', labelId: 'Restrict (cegah hapus)', labelEn: 'Restrict (prevent delete)', prismaAction: 'Restrict', sqlAction: 'RESTRICT' },
  { value: 'cascade', labelId: 'Cascade (ikut hapus)', labelEn: 'Cascade (delete child)', prismaAction: 'Cascade', sqlAction: 'CASCADE' },
  { value: 'set_null', labelId: 'Set Null (kosongkan)', labelEn: 'Set Null (nullify FK)', prismaAction: 'SetNull', sqlAction: 'SET NULL' },
  { value: 'no_action', labelId: 'No Action', labelEn: 'No Action', prismaAction: 'NoAction', sqlAction: 'NO ACTION' },
];

export function getColumnTypeOption(type: ColumnType): ColumnTypeOption {
  return COLUMN_TYPE_OPTIONS.find((item) => item.value === type) ?? COLUMN_TYPE_OPTIONS[0];
}

export function getEffectiveIdType(idType?: DatabaseIdType): DatabaseIdType {
  return idType && VALID_DATABASE_ID_TYPES.has(idType) ? idType : DEFAULT_DATABASE_ID_TYPE;
}

export function getEffectiveColumnFlags(
  col: Pick<DatabaseColumn, 'required' | 'isPrimaryKey' | 'isUnique' | 'isIndexed'>,
): {
  required: boolean;
  isPrimaryKey: boolean;
  isUnique: boolean;
  isIndexed: boolean;
} {
  const isPrimaryKey = Boolean(col.isPrimaryKey);
  return {
    isPrimaryKey,
    required: isPrimaryKey ? true : Boolean(col.required),
    isUnique: isPrimaryKey ? true : Boolean(col.isUnique),
    isIndexed: Boolean(col.isIndexed),
  };
}

export function normalizeDatabaseColumn(col: DatabaseColumn): DatabaseColumn {
  const flags = getEffectiveColumnFlags(col);
  const next: DatabaseColumn = {
    ...col,
    required: flags.required,
  };

  if (flags.isPrimaryKey) {
    next.isPrimaryKey = true;
    next.isUnique = true;
  } else {
    delete next.isPrimaryKey;
    if (flags.isUnique) {
      next.isUnique = true;
    } else {
      delete next.isUnique;
    }
  }

  if (flags.isIndexed) {
    next.isIndexed = true;
  } else {
    delete next.isIndexed;
  }

  if (col.defaultValue !== undefined) {
    const trimmed = col.defaultValue.trim();
    if (trimmed) {
      next.defaultValue = trimmed;
    } else {
      delete next.defaultValue;
    }
  }

  if (col.type === 'text') {
    const maxLen = sanitizeMaxLength(col.maxLength);
    if (maxLen !== undefined) {
      next.maxLength = maxLen;
    } else {
      delete next.maxLength;
    }
  } else {
    delete next.maxLength;
  }

  if (col.foreignKey) {
    next.foreignKey = {
      ...col.foreignKey,
      targetColumn: col.foreignKey.targetColumn.trim() || 'id',
    };
  } else {
    delete next.foreignKey;
  }

  return next;
}

export interface PrismaIdDefinition {
  prismaLine: string;
  technical: string;
  noteId: string;
  noteEn: string;
}

export function getPrismaIdDefinition(
  idType: DatabaseIdType,
  engine: DatabaseEngine,
): PrismaIdDefinition {
  const safeType = getEffectiveIdType(idType);

  if (engine === 'mongodb') {
    if (safeType === 'uuid' || safeType === 'cuid' || safeType === 'ulid') {
      return {
        prismaLine: `id String @id @default(${safeType}()) @map("_id")`,
        technical: `MongoDB _id (${safeType.toUpperCase()})`,
        noteId: 'Atau gunakan ObjectId bawaan MongoDB jika tidak butuh string kustom.',
        noteEn: 'Or use native MongoDB ObjectId if custom string IDs are not needed.',
      };
    }
    return {
      prismaLine: 'id String @id @default(auto()) @map("_id") @db.ObjectId',
      technical: 'MongoDB ObjectId (auto)',
      noteId: 'MongoDB tidak memakai integer auto-increment bawaan; disarankan ObjectId.',
      noteEn: 'MongoDB has no native auto-increment integer ID; ObjectId is recommended.',
    };
  }

  const isMysqlLike = engine === 'mysql' || engine === 'mariadb';
  const isSqlite = engine === 'sqlite';

  switch (safeType) {
    case 'uuid':
      if (isMysqlLike) {
        return {
          prismaLine: 'id String @id @default(uuid()) @db.Char(36)',
          technical: 'PK, Unique, UUID (CHAR(36))',
          noteId: 'MySQL/MariaDB menyimpan UUID sebagai CHAR(36).',
          noteEn: 'MySQL/MariaDB stores UUID as CHAR(36).',
        };
      }
      if (isSqlite) {
        return {
          prismaLine: 'id String @id @default(uuid())',
          technical: 'PK, Unique, UUID (TEXT)',
          noteId: 'SQLite tidak mendukung @db.Uuid; gunakan String.',
          noteEn: 'SQLite does not support @db.Uuid; store as String.',
        };
      }
      return {
        prismaLine: 'id String @id @default(uuid()) @db.Uuid',
        technical: 'PK, Unique, UUID (@db.Uuid)',
        noteId: 'Tipe native UUID pada PostgreSQL, otomatis unik.',
        noteEn: 'Native PostgreSQL UUID column, automatically unique.',
      };

    case 'cuid':
      return {
        prismaLine: 'id String @id @default(cuid())',
        technical: 'PK, Unique, CUID',
        noteId: 'String CUID dibuat otomatis oleh Prisma Client.',
        noteEn: 'CUID string auto-generated by Prisma Client.',
      };

    case 'ulid':
      return {
        prismaLine: 'id String @id @default(ulid())',
        technical: 'PK, Unique, ULID',
        noteId: 'String ULID urut berdasarkan waktu, otomatis unik.',
        noteEn: 'Time-sortable ULID string, automatically unique.',
      };

    case 'int4':
      return {
        prismaLine: 'id Int @id @default(autoincrement())',
        technical: 'PK, Unique, INT4 (SERIAL / AUTO_INCREMENT)',
        noteId: 'Signed 32-bit integer auto-increment.',
        noteEn: 'Signed 32-bit auto-increment integer.',
      };

    case 'int8':
      return {
        prismaLine: 'id BigInt @id @default(autoincrement())',
        technical: 'PK, Unique, INT8 / BIGINT (BIGSERIAL)',
        noteId: 'Signed 64-bit integer; serialize sebagai string di JSON API.',
        noteEn: 'Signed 64-bit integer; serialize as string in JSON responses.',
      };

    case 'uint4':
      if (isMysqlLike) {
        return {
          prismaLine: 'id Int @id @default(autoincrement()) @db.UnsignedInt',
          technical: 'PK, Unique, UINT4 (INT UNSIGNED)',
          noteId: 'Tipe native INT UNSIGNED pada MySQL/MariaDB.',
          noteEn: 'Native MySQL/MariaDB INT UNSIGNED column.',
        };
      }
      return {
        prismaLine: 'id Int @id @default(autoincrement())',
        technical: isSqlite
          ? 'PK, Unique, INT4 (CHECK id >= 0)'
          : 'PK, Unique, INT4 (SQL CHECK id >= 0)',
        noteId: isSqlite
          ? 'SQLite tidak punya unsigned; tambahkan CHECK (id >= 0).'
          : 'PostgreSQL tidak punya unsigned int native; tambahkan CHECK (id >= 0).',
        noteEn: isSqlite
          ? 'SQLite lacks native unsigned ints; enforce CHECK (id >= 0).'
          : 'PostgreSQL lacks native unsigned ints; add SQL CHECK (id >= 0).',
      };

    case 'uint8':
      if (isMysqlLike) {
        return {
          prismaLine: 'id BigInt @id @default(autoincrement()) @db.UnsignedBigInt',
          technical: 'PK, Unique, UINT8 (BIGINT UNSIGNED)',
          noteId: 'Tipe native BIGINT UNSIGNED; serialize sebagai string di JSON API.',
          noteEn: 'Native MySQL/MariaDB BIGINT UNSIGNED; serialize as string in JSON API.',
        };
      }
      return {
        prismaLine: 'id BigInt @id @default(autoincrement())',
        technical: isSqlite
          ? 'PK, Unique, BIGINT (CHECK id >= 0)'
          : 'PK, Unique, BIGINT (SQL CHECK id >= 0)',
        noteId: isSqlite
          ? 'SQLite tidak punya uint8; gunakan BigInt + CHECK (id >= 0).'
          : 'PostgreSQL tidak punya uint8 native; gunakan BigInt + CHECK (id >= 0).',
        noteEn: isSqlite
          ? 'SQLite lacks native uint8; use BigInt + CHECK (id >= 0).'
          : 'PostgreSQL lacks native uint8; use BigInt + CHECK (id >= 0).',
      };
  }
}

export function getPrismaColumnTypeHint(
  colType: ColumnType,
  engine: DatabaseEngine,
  maxLength?: number,
): string {
  const isMysqlLike = engine === 'mysql' || engine === 'mariadb';
  const isSqlite = engine === 'sqlite';
  const safeMaxLen = colType === 'text' ? sanitizeMaxLength(maxLength) : undefined;

  switch (colType) {
    case 'text':
      if (safeMaxLen !== undefined) {
        if (isSqlite || engine === 'mongodb') {
          return `String (max ${safeMaxLen} chars; validate in app/Zod)`;
        }
        return `String @db.VarChar(${safeMaxLen})`;
      }
      return getColumnTypeOption(colType).technical;
    case 'uuid':
      if (isMysqlLike) return 'String @db.Char(36)';
      if (isSqlite) return 'String (UUID)';
      if (engine === 'mongodb') return 'String (UUID)';
      return 'String @db.Uuid';
    case 'int4':
      return 'Int (32-bit)';
    case 'int8':
      return 'BigInt (64-bit)';
    case 'uint4':
      return isMysqlLike ? 'Int @db.UnsignedInt' : 'Int (CHECK >= 0)';
    case 'uint8':
      return isMysqlLike ? 'BigInt @db.UnsignedBigInt' : 'BigInt (CHECK >= 0)';
    case 'json':
      return engine === 'postgresql' ? 'Json (@db.JsonB)' : 'Json';
    default:
      return getColumnTypeOption(colType).technical;
  }
}

export interface TableTargetColumnOption {
  name: string;
  isPrimaryKey: boolean;
  isUnique: boolean;
}

export function getTableTargetColumns(table: DatabaseNodeData): TableTargetColumnOption[] {
  const result: TableTargetColumnOption[] = [
    { name: 'id', isPrimaryKey: true, isUnique: true },
  ];
  const seen = new Set<string>(['id']);

  for (const col of table.columns) {
    const trimmed = col.name.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    const flags = getEffectiveColumnFlags(col);
    result.push({
      name: trimmed,
      isPrimaryKey: flags.isPrimaryKey,
      isUnique: flags.isUnique,
    });
  }

  return result;
}

export function formatDbCardinalityTag(cardinality: DbCardinality): string {
  switch (cardinality) {
    case 'one_to_one':
      return '1:1';
    case 'one_to_many':
      return '1:N';
    case 'many_to_many':
      return 'M:N';
  }
}

export function formatOnDeleteLabel(action: DbOnDeleteAction, lang: ProjectLanguage): string {
  const opt = ON_DELETE_OPTIONS.find((item) => item.value === action) ?? ON_DELETE_OPTIONS[0];
  return lang === 'id' ? opt.labelId : opt.labelEn;
}

export function getOnDeletePrismaAction(action?: DbOnDeleteAction): string {
  const opt = ON_DELETE_OPTIONS.find((item) => item.value === action) ?? ON_DELETE_OPTIONS[0];
  return opt.prismaAction;
}
