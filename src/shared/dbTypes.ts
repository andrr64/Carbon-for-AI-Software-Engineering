import type {
  ColumnType,
  DatabaseColumn,
  DatabaseEngine,
  DatabaseIdType,
  DatabaseNodeData,
  DbCardinality,
  DbOnDeleteAction,
  PasswordHashAlgorithm,
  PasswordHashConfig,
  PasswordHashStrength,
  ProjectLanguage,
} from './types';

export const DEFAULT_DATABASE_ID_TYPE: DatabaseIdType = 'uuid';
export const DEFAULT_PASSWORD_HASH_ALGORITHM: PasswordHashAlgorithm = 'argon2id';
export const MAX_COLUMN_TEXT_LENGTH = 65_535;
export const ARGON2_MEMORY_PRESETS_KIB = [16384, 32768, 65536, 131072, 262144] as const;
export const SCRYPT_N_PRESETS = [4096, 8192, 16384, 32768, 65536, 131072] as const;

export interface PasswordHashAlgorithmOption {
  value: PasswordHashAlgorithm;
  labelId: string;
  labelEn: string;
  shortLabel: string;
  recommended?: boolean;
}

export const PASSWORD_HASH_ALGORITHM_OPTIONS: readonly PasswordHashAlgorithmOption[] = [
  {
    value: 'argon2id',
    labelId: 'Argon2id (Disarankan)',
    labelEn: 'Argon2id (Recommended)',
    shortLabel: 'Argon2id',
    recommended: true,
  },
  {
    value: 'argon2i',
    labelId: 'Argon2i',
    labelEn: 'Argon2i',
    shortLabel: 'Argon2i',
  },
  {
    value: 'bcrypt',
    labelId: 'Bcrypt (Crypt)',
    labelEn: 'Bcrypt (Crypt)',
    shortLabel: 'Bcrypt',
  },
  {
    value: 'scrypt',
    labelId: 'Scrypt',
    labelEn: 'Scrypt',
    shortLabel: 'Scrypt',
  },
  {
    value: 'pbkdf2_sha256',
    labelId: 'PBKDF2 (HMAC-SHA256)',
    labelEn: 'PBKDF2 (HMAC-SHA256)',
    shortLabel: 'PBKDF2',
  },
  {
    value: 'sha256',
    labelId: 'SHA-256 (Lemah untuk password)',
    labelEn: 'SHA-256 (Weak for passwords)',
    shortLabel: 'SHA-256',
  },
  {
    value: 'md5',
    labelId: 'MD5 (Sangat lemah / tidak aman)',
    labelEn: 'MD5 (Insecure / broken)',
    shortLabel: 'MD5',
  },
];

export const VALID_PASSWORD_HASH_ALGORITHMS = new Set<PasswordHashAlgorithm>(
  PASSWORD_HASH_ALGORITHM_OPTIONS.map((item) => item.value),
);

function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(max, Math.max(min, Math.floor(raw)));
  }
  return fallback;
}

function snapScryptN(raw: unknown): number {
  const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : 32768;
  let nearest: number = SCRYPT_N_PRESETS[0];
  let bestDist = Math.abs(value - nearest);
  for (const preset of SCRYPT_N_PRESETS) {
    const dist = Math.abs(value - preset);
    if (dist < bestDist) {
      bestDist = dist;
      nearest = preset;
    }
  }
  return nearest;
}

export function getPasswordHashAlgorithmOption(
  algorithm: PasswordHashAlgorithm,
): PasswordHashAlgorithmOption {
  return (
    PASSWORD_HASH_ALGORITHM_OPTIONS.find((item) => item.value === algorithm) ??
    PASSWORD_HASH_ALGORITHM_OPTIONS[0]
  );
}

export function createDefaultPasswordHashConfig(
  algorithm: PasswordHashAlgorithm = DEFAULT_PASSWORD_HASH_ALGORITHM,
): PasswordHashConfig {
  switch (algorithm) {
    case 'argon2id':
    case 'argon2i':
      return {
        algorithm,
        useRandomSalt: true,
        saltBytes: 16,
        memoryCostKiB: 65536,
        timeCost: 3,
        parallelism: 1,
        hashLength: 32,
        usePepper: false,
      };
    case 'bcrypt':
      return {
        algorithm: 'bcrypt',
        useRandomSalt: true,
        saltBytes: 16,
        costFactor: 12,
        usePepper: false,
      };
    case 'scrypt':
      return {
        algorithm: 'scrypt',
        useRandomSalt: true,
        saltBytes: 16,
        scryptN: 32768,
        scryptR: 8,
        scryptP: 1,
        hashLength: 64,
        usePepper: false,
      };
    case 'pbkdf2_sha256':
      return {
        algorithm: 'pbkdf2_sha256',
        useRandomSalt: true,
        saltBytes: 16,
        iterations: 600000,
        hashLength: 32,
        usePepper: false,
      };
    case 'sha256':
      return {
        algorithm: 'sha256',
        useRandomSalt: true,
        saltBytes: 16,
        usePepper: false,
      };
    case 'md5':
      return {
        algorithm: 'md5',
        useRandomSalt: false,
        usePepper: false,
      };
  }
}

export function sanitizePasswordHashConfig(raw: unknown): PasswordHashConfig {
  const input =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const rawAlgo = input.algorithm;
  const algorithm: PasswordHashAlgorithm =
    typeof rawAlgo === 'string' &&
    VALID_PASSWORD_HASH_ALGORITHMS.has(rawAlgo as PasswordHashAlgorithm)
      ? (rawAlgo as PasswordHashAlgorithm)
      : DEFAULT_PASSWORD_HASH_ALGORITHM;
  const defaults = createDefaultPasswordHashConfig(algorithm);
  const usePepper = Boolean(input.usePepper);

  switch (algorithm) {
    case 'argon2id':
    case 'argon2i':
      return {
        algorithm,
        useRandomSalt: true,
        saltBytes: clampInt(input.saltBytes, defaults.saltBytes ?? 16, 8, 64),
        memoryCostKiB: clampInt(
          input.memoryCostKiB,
          defaults.memoryCostKiB ?? 65536,
          8192,
          1048576,
        ),
        timeCost: clampInt(input.timeCost, defaults.timeCost ?? 3, 1, 20),
        parallelism: clampInt(input.parallelism, defaults.parallelism ?? 1, 1, 16),
        hashLength: clampInt(input.hashLength, defaults.hashLength ?? 32, 16, 64),
        usePepper,
      };
    case 'bcrypt':
      return {
        algorithm: 'bcrypt',
        useRandomSalt: true,
        saltBytes: 16,
        costFactor: clampInt(input.costFactor, defaults.costFactor ?? 12, 4, 16),
        usePepper,
      };
    case 'scrypt':
      return {
        algorithm: 'scrypt',
        useRandomSalt: true,
        saltBytes: clampInt(input.saltBytes, defaults.saltBytes ?? 16, 8, 64),
        scryptN: input.scryptN !== undefined ? snapScryptN(input.scryptN) : (defaults.scryptN ?? 32768),
        scryptR: clampInt(input.scryptR, defaults.scryptR ?? 8, 1, 32),
        scryptP: clampInt(input.scryptP, defaults.scryptP ?? 1, 1, 16),
        hashLength: clampInt(input.hashLength, defaults.hashLength ?? 64, 16, 64),
        usePepper,
      };
    case 'pbkdf2_sha256':
      return {
        algorithm: 'pbkdf2_sha256',
        useRandomSalt: true,
        saltBytes: clampInt(input.saltBytes, defaults.saltBytes ?? 16, 8, 64),
        iterations: clampInt(input.iterations, defaults.iterations ?? 600000, 1000, 5000000),
        hashLength: clampInt(input.hashLength, defaults.hashLength ?? 32, 16, 64),
        usePepper,
      };
    case 'sha256': {
      const useRandomSalt =
        typeof input.useRandomSalt === 'boolean'
          ? input.useRandomSalt
          : Boolean(defaults.useRandomSalt);
      return {
        algorithm: 'sha256',
        useRandomSalt,
        ...(useRandomSalt
          ? { saltBytes: clampInt(input.saltBytes, defaults.saltBytes ?? 16, 8, 64) }
          : {}),
        usePepper,
      };
    }
    case 'md5': {
      const useRandomSalt =
        typeof input.useRandomSalt === 'boolean'
          ? input.useRandomSalt
          : Boolean(defaults.useRandomSalt);
      return {
        algorithm: 'md5',
        useRandomSalt,
        ...(useRandomSalt ? { saltBytes: clampInt(input.saltBytes, 16, 8, 64) } : {}),
        usePepper,
      };
    }
  }
}

export interface PasswordHashStrengthAssessment {
  level: PasswordHashStrength;
  labelId: string;
  labelEn: string;
  reasonId: string;
  reasonEn: string;
}

export function evaluatePasswordHashStrength(
  config?: PasswordHashConfig,
): PasswordHashStrengthAssessment {
  const cfg = sanitizePasswordHashConfig(config);

  switch (cfg.algorithm) {
    case 'md5':
      return {
        level: 'insecure',
        labelId: 'Sangat Lemah (Tidak Aman)',
        labelEn: 'Insecure (Broken)',
        reasonId:
          'MD5 sudah mudah ditembus dengan brute-force dan rainbow table. Sangat disarankan ganti ke Argon2id.',
        reasonEn:
          'MD5 is cryptographically broken and vulnerable to rainbow tables and GPU brute-force. Switch to Argon2id.',
      };
    case 'sha256':
      if (!cfg.useRandomSalt) {
        return {
          level: 'insecure',
          labelId: 'Sangat Lemah (Tanpa Salt)',
          labelEn: 'Insecure (Unsalted)',
          reasonId:
            'SHA-256 tanpa random salt membuat password sama menghasilkan hash sama dan sangat mudah ditebak massal.',
          reasonEn:
            'Unsalted SHA-256 produces identical hashes for identical passwords and is trivial to attack with lookup tables.',
        };
      }
      return {
        level: 'weak',
        labelId: 'Lemah untuk Password',
        labelEn: 'Weak for Passwords',
        reasonId:
          'SHA-256 terlalu cepat dihitung sehingga rentan serangan brute-force GPU. Disarankan ganti ke Argon2id atau Bcrypt.',
        reasonEn:
          'SHA-256 is a fast general-purpose hash vulnerable to GPU brute-force. Switch to Argon2id or Bcrypt.',
      };
    case 'bcrypt': {
      const cost = cfg.costFactor ?? 12;
      if (cost < 10) {
        return {
          level: 'weak',
          labelId: 'Lemah (Putaran Rendah)',
          labelEn: 'Weak (Low Cost)',
          reasonId: `Cost factor ${cost} terlalu kecil. Naikkan minimal ke 10 (disarankan 12).`,
          reasonEn: `Cost factor ${cost} is too low. Increase to at least 10 (12 recommended).`,
        };
      }
      if (cost === 10) {
        return {
          level: 'moderate',
          labelId: 'Sedang (Cukup)',
          labelEn: 'Moderate',
          reasonId: 'Cost factor 10 cukup untuk dasar, tetapi disarankan 12 untuk perlindungan lebih kuat.',
          reasonEn: 'Cost factor 10 is baseline acceptable; 12 is recommended for stronger resistance.',
        };
      }
      return {
        level: 'strong',
        labelId: 'Kuat',
        labelEn: 'Strong',
        reasonId: `Bcrypt cost factor ${cost} (${(2 ** cost).toLocaleString('id-ID')} putaran) dengan random salt otomatis 16 byte.`,
        reasonEn: `Bcrypt cost factor ${cost} (${2 ** cost} rounds) with automatic 16-byte random salt.`,
      };
    }
    case 'argon2id': {
      const mem = cfg.memoryCostKiB ?? 65536;
      const time = cfg.timeCost ?? 3;
      if (mem < 19456 || time < 2) {
        return {
          level: 'moderate',
          labelId: 'Sedang (Parameter Rendah)',
          labelEn: 'Moderate (Low Parameters)',
          reasonId: 'Disarankan memori minimal 19 MB (standar 64 MB) dan putaran minimal 2 (standar 3).',
          reasonEn: 'Use at least 19 MiB memory (64 MiB recommended) and 2+ iterations (3 recommended).',
        };
      }
      return {
        level: 'strong',
        labelId: 'Sangat Kuat (Disarankan)',
        labelEn: 'Strong (Recommended)',
        reasonId: `Argon2id tahan terhadap serangan GPU maupun side-channel (${Math.round(mem / 1024)} MB, ${time} putaran, random salt ${cfg.saltBytes ?? 16}B).`,
        reasonEn: `Argon2id resists both GPU and side-channel attacks (${Math.round(mem / 1024)} MiB, ${time} iterations, ${cfg.saltBytes ?? 16}B random salt).`,
      };
    }
    case 'argon2i': {
      const mem = cfg.memoryCostKiB ?? 65536;
      const time = cfg.timeCost ?? 3;
      if (mem < 19456 || time < 2) {
        return {
          level: 'moderate',
          labelId: 'Sedang (Parameter Rendah)',
          labelEn: 'Moderate (Low Parameters)',
          reasonId: 'Disarankan memori minimal 19 MB (standar 64 MB) dan putaran minimal 2.',
          reasonEn: 'Use at least 19 MiB memory (64 MiB recommended) and 2+ iterations.',
        };
      }
      return {
        level: 'strong',
        labelId: 'Kuat',
        labelEn: 'Strong',
        reasonId: `Argon2i (${Math.round(mem / 1024)} MB, ${time} putaran, random salt ${cfg.saltBytes ?? 16}B). Argon2id tetap sedikit lebih disarankan.`,
        reasonEn: `Argon2i (${Math.round(mem / 1024)} MiB, ${time} iterations, ${cfg.saltBytes ?? 16}B random salt). Argon2id is slightly preferred for general apps.`,
      };
    }
    case 'scrypt': {
      const n = cfg.scryptN ?? 32768;
      if (n < 16384) {
        return {
          level: 'weak',
          labelId: 'Lemah (N Rendah)',
          labelEn: 'Weak (Low N)',
          reasonId: `Cost N=${n} terlalu rendah. Naikkan minimal ke 16384 (disarankan 32768).`,
          reasonEn: `Cost N=${n} is too low. Raise to at least 16384 (32768 recommended).`,
        };
      }
      if (n === 16384) {
        return {
          level: 'moderate',
          labelId: 'Sedang',
          labelEn: 'Moderate',
          reasonId: 'Cost N=16384 cukup, disarankan N=32768 untuk ketahanan ekstra.',
          reasonEn: 'Cost N=16384 is acceptable; N=32768 is recommended for stronger defense.',
        };
      }
      return {
        level: 'strong',
        labelId: 'Kuat',
        labelEn: 'Strong',
        reasonId: `Scrypt (N=${n}, r=${cfg.scryptR ?? 8}, p=${cfg.scryptP ?? 1}) dengan random salt ${cfg.saltBytes ?? 16}B.`,
        reasonEn: `Scrypt (N=${n}, r=${cfg.scryptR ?? 8}, p=${cfg.scryptP ?? 1}) with ${cfg.saltBytes ?? 16}B random salt.`,
      };
    }
    case 'pbkdf2_sha256': {
      const iters = cfg.iterations ?? 600000;
      if (iters < 100000) {
        return {
          level: 'weak',
          labelId: 'Lemah (Putaran Terlalu Sedikit)',
          labelEn: 'Weak (Too Few Iterations)',
          reasonId: `Putaran ${iters.toLocaleString('id-ID')} di bawah standar aman. Naikkan minimal ke 600.000 putaran.`,
          reasonEn: `${iters} iterations is below safe thresholds. Raise to at least 600,000 iterations.`,
        };
      }
      if (iters < 600000) {
        return {
          level: 'moderate',
          labelId: 'Sedang',
          labelEn: 'Moderate',
          reasonId: 'Rekomendasi OWASP untuk PBKDF2-HMAC-SHA256 adalah minimal 600.000 putaran.',
          reasonEn: 'OWASP recommends at least 600,000 iterations for PBKDF2-HMAC-SHA256.',
        };
      }
      return {
        level: 'strong',
        labelId: 'Kuat',
        labelEn: 'Strong',
        reasonId: `PBKDF2-HMAC-SHA256 dengan ${iters.toLocaleString('id-ID')} putaran dan random salt ${cfg.saltBytes ?? 16}B.`,
        reasonEn: `PBKDF2-HMAC-SHA256 with ${iters} iterations and ${cfg.saltBytes ?? 16}B random salt.`,
      };
    }
  }
}

export function formatPasswordHashParamsSummary(config: PasswordHashConfig): string {
  const cfg = sanitizePasswordHashConfig(config);
  const pepperSuffix = cfg.usePepper ? ', pepper=env(PASSWORD_PEPPER)' : '';

  switch (cfg.algorithm) {
    case 'argon2id':
    case 'argon2i':
      return `${cfg.algorithm} (memory=${cfg.memoryCostKiB ?? 65536}KiB, iterations=${cfg.timeCost ?? 3}, parallelism=${cfg.parallelism ?? 1}, randomSalt=${cfg.saltBytes ?? 16}B, hashLen=${cfg.hashLength ?? 32}B${pepperSuffix})`;
    case 'bcrypt':
      return `bcrypt (costFactor=${cfg.costFactor ?? 12} [${2 ** (cfg.costFactor ?? 12)} rounds], autoRandomSalt=16B${pepperSuffix})`;
    case 'scrypt':
      return `scrypt (N=${cfg.scryptN ?? 32768}, r=${cfg.scryptR ?? 8}, p=${cfg.scryptP ?? 1}, randomSalt=${cfg.saltBytes ?? 16}B, hashLen=${cfg.hashLength ?? 64}B${pepperSuffix})`;
    case 'pbkdf2_sha256':
      return `pbkdf2_sha256 (iterations=${cfg.iterations ?? 600000}, randomSalt=${cfg.saltBytes ?? 16}B, hashLen=${cfg.hashLength ?? 32}B${pepperSuffix})`;
    case 'sha256':
      return `sha256 (${cfg.useRandomSalt ? `randomSalt=${cfg.saltBytes ?? 16}B` : 'unsalted, INSECURE'}${pepperSuffix})`;
    case 'md5':
      return `md5 (${cfg.useRandomSalt ? `randomSalt=${cfg.saltBytes ?? 16}B` : 'unsalted'}, INSECURE${pepperSuffix})`;
  }
}

export function sanitizeMaxLength(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const rounded = Math.floor(raw);
    if (rounded >= 1) return Math.min(MAX_COLUMN_TEXT_LENGTH, rounded);
  }
  return undefined;
}

export function formatColumnTypeShortLabel(
  col: Pick<DatabaseColumn, 'type' | 'maxLength' | 'passwordHash'>,
): string {
  const base = getColumnTypeOption(col.type).shortLabel;
  if (col.type === 'text' && col.maxLength) {
    return `${base}(${col.maxLength})`;
  }
  if (col.type === 'password_hash') {
    const cfg = sanitizePasswordHashConfig(col.passwordHash);
    if (cfg.algorithm === 'bcrypt') {
      return `${base}·Bcrypt(${cfg.costFactor ?? 12})`;
    }
    return `${base}·${getPasswordHashAlgorithmOption(cfg.algorithm).shortLabel}`;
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
  { value: 'password_hash', labelId: 'Password Hash', labelEn: 'Password Hash', shortLabel: 'Hash', technical: 'string (password hash)' },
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
    delete next.passwordHash;
  } else if (col.type === 'password_hash') {
    delete next.maxLength;
    next.passwordHash = sanitizePasswordHashConfig(col.passwordHash);
  } else {
    delete next.maxLength;
    delete next.passwordHash;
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
    case 'password_hash':
      if (isSqlite || engine === 'mongodb') {
        return 'String (password hash)';
      }
      return 'String @db.VarChar(255)';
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
