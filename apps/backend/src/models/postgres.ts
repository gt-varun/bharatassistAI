import { randomBytes } from 'node:crypto';
import { getPool, withTransaction } from '../config/db.js';

type Row = Record<string, any>;
type Filter = Record<string, any>;

export interface PostgresModelOptions {
  defaults?: Row | (() => Row);
  timestamps?: boolean | 'updated-only' | 'created-only';
  toJSON?: (value: Row) => Row;
}

export interface PostgresDocument<T = Row> extends Row {
  _id: string;
  id: string;
  toObject(): T & { _id: string };
  toJSON(): Row;
  save(): Promise<this>;
}

function clone<T>(value: T): T {
  if (value === undefined || value === null) return value;
  if (value instanceof Date) return new Date(value.getTime()) as T;
  if (Array.isArray(value)) return value.map((item) => clone(item)) as T;
  if (typeof value === 'object') {
    // Walking enumerable data fields deliberately avoids invoking the
    // hydrated document's non-enumerable toJSON hook, which itself calls
    // persistable() and would recurse forever through JSON.stringify.
    const result: Row = {};
    for (const [key, item] of Object.entries(value as Row)) result[key] = clone(item);
    return result as T;
  }
  return value;
}

function relationColumns(document: Row): any[] {
  return [document.userId ?? null, document.schemeId ?? null, document.slug ?? null, document.phone ?? null,
    document.email ?? null, document.logEntryId ?? null, document.versionNumber ?? null, document.sourceUrl ?? null];
}

function pathValue(value: Row, path: string): any {
  return path.split('.').reduce((current, key) => current == null ? undefined : current[key], value);
}

function equal(left: any, right: any): boolean {
  if (left instanceof Date) left = left.toISOString();
  if (right instanceof Date) right = right.toISOString();
  if (Array.isArray(left)) return Array.isArray(right) ? JSON.stringify(left) === JSON.stringify(right) : left.some((item) => equal(item, right));
  if (left && typeof left === 'object' && right && typeof right === 'object') return JSON.stringify(left) === JSON.stringify(right);
  return left === right;
}

function comparable(value: any): any {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value)) return Date.parse(value);
  return value;
}

function conditionMatches(actual: any, expected: any): boolean {
  if (expected instanceof RegExp) {
    const values = Array.isArray(actual) ? actual : [actual];
    return values.some((value) => {
      expected.lastIndex = 0;
      return typeof value === 'string' && expected.test(value);
    });
  }

  if (expected && typeof expected === 'object' && !Array.isArray(expected) && Object.keys(expected).some((key) => key.startsWith('$'))) {
    return Object.entries(expected).every(([operator, operand]) => {
      const values = Array.isArray(actual) ? actual : [actual];
      switch (operator) {
        case '$in': return (operand as any[]).some((item) => values.some((value) => equal(value, item)));
        case '$nin': return !(operand as any[]).some((item) => values.some((value) => equal(value, item)));
        case '$ne': return actual === undefined ? operand !== null : !values.some((value) => equal(value, operand));
        case '$eq': return values.some((value) => equal(value, operand));
        case '$gt': return values.some((value) => comparable(value) > comparable(operand));
        case '$gte': return values.some((value) => comparable(value) >= comparable(operand));
        case '$lt': return values.some((value) => comparable(value) < comparable(operand));
        case '$lte': return values.some((value) => comparable(value) <= comparable(operand));
        case '$exists': return Boolean(operand) === (actual !== undefined);
        case '$type': return operand === 'string' ? typeof actual === 'string' : operand === 'number' ? typeof actual === 'number' : false;
        case '$elemMatch': return Array.isArray(actual) && actual.some((item) => matches(item, operand as Filter));
        default: throw new Error(`Unsupported PostgreSQL document filter operator: ${operator}`);
      }
    });
  }

  if (actual === undefined || actual === null) return expected == null;
  return Array.isArray(actual) && !Array.isArray(expected)
    ? actual.some((value) => equal(value, expected))
    : equal(actual, expected);
}

function matches(document: Row, filter: Filter = {}): boolean {
  return Object.entries(filter).every(([key, expected]) => {
    if (key === '$or') return (expected as Filter[]).some((part) => matches(document, part));
    if (key === '$and') return (expected as Filter[]).every((part) => matches(document, part));
    if (key === '$nor') return !(expected as Filter[]).some((part) => matches(document, part));
    return conditionMatches(pathValue(document, key), expected);
  });
}

function setPath(target: Row, path: string, value: any): void {
  const parts = path.split('.');
  const last = parts.pop()!;
  let cursor = target;
  for (const part of parts) {
    if (!cursor[part] || typeof cursor[part] !== 'object') cursor[part] = {};
    cursor = cursor[part];
  }
  cursor[last] = clone(value);
}

function unsetPath(target: Row, path: string): void {
  const parts = path.split('.');
  const last = parts.pop()!;
  const parent = parts.reduce((cursor, part) => cursor?.[part], target);
  if (parent && typeof parent === 'object') delete parent[last];
}

function equalityFields(filter: Filter): Row {
  const result: Row = {};
  for (const [key, value] of Object.entries(filter)) {
    if (key.startsWith('$')) continue;
    if (value instanceof RegExp) continue;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if ('$eq' in value) setPath(result, key, value.$eq);
      continue;
    }
    setPath(result, key, value);
  }
  return result;
}

function applyUpdate(document: Row, update: Row, inserting = false): Row {
  const result = clone(document);
  const hasOperators = Object.keys(update).some((key) => key.startsWith('$'));
  if (!hasOperators) {
    Object.assign(result, clone(update));
    return result;
  }

  for (const [path, value] of Object.entries(update.$set ?? {})) setPath(result, path, value);
  if (inserting) for (const [path, value] of Object.entries(update.$setOnInsert ?? {})) setPath(result, path, value);
  for (const path of Object.keys(update.$unset ?? {})) unsetPath(result, path);
  for (const [path, amount] of Object.entries(update.$inc ?? {})) setPath(result, path, (Number(pathValue(result, path)) || 0) + Number(amount));
  for (const [path, item] of Object.entries(update.$addToSet ?? {})) {
    const current = pathValue(result, path);
    const values = Array.isArray(current) ? current : [];
    const additions = (item as any)?.$each ?? [item];
    for (const addition of additions) if (!values.some((value) => equal(value, addition))) values.push(clone(addition));
    setPath(result, path, values);
  }
  for (const [path, item] of Object.entries(update.$push ?? {})) {
    const current = pathValue(result, path);
    const values = Array.isArray(current) ? current : [];
    values.push(...clone((item as any)?.$each ?? [item]));
    setPath(result, path, values);
  }
  for (const [path, condition] of Object.entries(update.$pull ?? {})) {
    const values = pathValue(result, path);
    if (Array.isArray(values)) setPath(result, path, values.filter((value) => !conditionMatches(value, condition)));
  }
  return result;
}

function project(document: Row, selection?: string | Row): Row {
  if (!selection) return document;
  const fields = typeof selection === 'string' ? selection.split(/\s+/).filter(Boolean) : Object.keys(selection).filter((key) => selection[key]);
  const excluded = typeof selection === 'string' ? selection.split(/\s+/).filter((key) => key.startsWith('-')).map((key) => key.slice(1)) : Object.keys(selection).filter((key) => selection[key] === 0);
  if (excluded.length) {
    const result = clone(document);
    for (const key of excluded) unsetPath(result, key);
    return result;
  }
  if (!fields.length || (typeof selection !== 'string' && !fields.length)) return document;
  const result: Row = {};
  if (document._id !== undefined) result._id = document._id;
  for (const field of fields) if (!field.startsWith('-') && pathValue(document, field) !== undefined) setPath(result, field, pathValue(document, field));
  return result;
}

type Mutation = { kind: 'update' | 'delete'; update?: Row; options?: Row };

export class PostgresQuery implements PromiseLike<any> {
  private sortSpec: Row | null = null;
  private offset = 0;
  private rowLimit: number | null = null;
  private selection?: string | Row;
  private populateSpec?: { path: string; select?: string };
  private isLean = false;

  constructor(
    private readonly model: PostgresModel,
    private readonly filter: Filter,
    private readonly many: boolean,
    private readonly mutation?: Mutation,
    selection?: string | Row
  ) { this.selection = selection; }

  lean(): this { this.isLean = true; return this; }
  select(selection: string | Row): this { this.selection = selection; return this; }
  sort(spec: Row): this { this.sortSpec = spec; return this; }
  skip(count: number): this { this.offset = Math.max(0, count); return this; }
  limit(count: number): this { this.rowLimit = Math.max(0, count); return this; }
  populate(path: string, select?: string): this { this.populateSpec = { path, select }; return this; }

  async exec(): Promise<any> {
    let documents: Row[];
    let result: any;
    if (this.mutation) {
      result = await this.runMutation();
      documents = this.many ? result ?? [] : result ? [result] : [];
    } else {
      const { rows } = await getPool().query(`SELECT id, document FROM "${this.model.collection}"`);
      documents = rows.map((row) => ({ ...row.document, _id: row.id })).filter((doc) => matches(doc, this.filter));
      if (this.sortSpec) {
        const terms = Object.entries(this.sortSpec);
        documents.sort((left, right) => {
          for (const [field, direction] of terms) {
            const a = comparable(pathValue(left, field));
            const b = comparable(pathValue(right, field));
            if (a === b) continue;
            const result = a == null ? -1 : b == null ? 1 : a < b ? -1 : 1;
            return result * (direction === -1 || direction === 'desc' ? -1 : 1);
          }
          return 0;
        });
      }
      if (this.offset) documents = documents.slice(this.offset);
      if (this.rowLimit !== null) documents = documents.slice(0, this.rowLimit);
      documents = documents.map((doc) => project(doc, this.selection));
      if (!this.many) documents = documents.slice(0, 1);
      result = this.many ? documents : documents[0] ?? null;
    }

    if (this.populateSpec && documents.length) {
      documents = await Promise.all(documents.map((doc) => this.model.populate(doc, this.populateSpec!)));
      result = this.many ? documents : documents[0] ?? null;
    }
    if (this.isLean) return result;
    return Array.isArray(result)
      ? result.map((doc) => this.model.hydrate(doc))
      : result ? this.model.hydrate(result) : null;
  }

  private async runMutation(): Promise<any> {
    const mutation = this.mutation!;
    return withTransaction(async (client) => {
      const { rows } = await client.query(`SELECT id, document FROM "${this.model.collection}" FOR UPDATE`);
      const found = rows.map((row) => ({ ...row.document, _id: row.id })).find((doc) => matches(doc, this.filter));

      if (mutation.kind === 'delete') {
        if (!found) return null;
        await client.query(`DELETE FROM "${this.model.collection}" WHERE id = $1`, [found._id]);
        return found;
      }

      if (found) {
        const updated = this.model.applyDefaults(applyUpdate(found, mutation.update ?? {}));
        await client.query(
          `UPDATE "${this.model.collection}" SET document=$2::jsonb, user_id=$3, scheme_id=$4, slug=$5, phone=$6, email=$7, log_entry_id=$8, version_number=$9, source_url=$10, updated_at=NOW() WHERE id=$1`,
          [found._id, JSON.stringify(this.model.persistable(updated)), ...relationColumns(updated)]
        );
        return mutation.options?.new || mutation.options?.returnDocument === 'after' ? updated : found;
      }

      if (!mutation.options?.upsert) return null;
      const base = this.model.applyDefaults(equalityFields(this.filter));
      const inserted = this.model.applyDefaults(applyUpdate(base, mutation.update ?? {}, true));
      const id = inserted._id || randomBytes(12).toString('hex');
      inserted._id = id;
      await client.query(
        `INSERT INTO "${this.model.collection}" (id, document, user_id, scheme_id, slug, phone, email, log_entry_id, version_number, source_url) VALUES ($1, $2::jsonb, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [id, JSON.stringify(this.model.persistable(inserted)), ...relationColumns(inserted)]
      );
      return inserted;
    });
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: any) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> { return this.exec().then(onfulfilled, onrejected); }
  catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | null): Promise<any | TResult> { return this.exec().catch(onrejected); }
  finally(onfinally?: (() => void) | null): Promise<any> { return this.exec().finally(onfinally ?? undefined); }
}

export class PostgresModel {
  constructor(readonly collection: string, private readonly options: PostgresModelOptions = {}) {}

  applyDefaults(value: Row, timestamps: PostgresModelOptions['timestamps'] = this.options.timestamps ?? true): Row {
    const defaults = typeof this.options.defaults === 'function' ? this.options.defaults() : this.options.defaults ?? {};
    const result = { ...defaults, ...clone(value) };
    const now = new Date().toISOString();
    if (!result._id) result._id = randomBytes(12).toString('hex');
    if (timestamps === true || timestamps === 'created-only') {
      if (!result.createdAt) result.createdAt = now;
    }
    if (timestamps === true || timestamps === 'updated-only') result.updatedAt = now;
    return result;
  }

  persistable(value: Row): Row {
    const result = clone(value);
    delete result.id;
    return result;
  }

  hydrate(value: Row): Row {
    const document = clone(value);
    document.id = document._id;
    Object.defineProperties(document, {
      toObject: { enumerable: false, value: () => clone(this.persistable(document)) },
      toJSON: { enumerable: false, value: () => this.options.toJSON ? this.options.toJSON(clone(this.persistable(document))) : clone(this.persistable(document)) },
      save: { enumerable: false, value: async () => this.save(document) }
    });
    return document;
  }

  async save(document: Row): Promise<Row> {
    const value = this.applyDefaults(document);
    await getPool().query(
      `INSERT INTO "${this.collection}" (id, document, user_id, scheme_id, slug, phone, email, log_entry_id, version_number, source_url) VALUES ($1, $2::jsonb, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (id) DO UPDATE SET document=EXCLUDED.document, user_id=EXCLUDED.user_id, scheme_id=EXCLUDED.scheme_id, slug=EXCLUDED.slug, phone=EXCLUDED.phone, email=EXCLUDED.email, log_entry_id=EXCLUDED.log_entry_id, version_number=EXCLUDED.version_number, source_url=EXCLUDED.source_url, updated_at=NOW()`,
      [value._id, JSON.stringify(this.persistable(value)), ...relationColumns(value)]
    );
    Object.assign(document, value);
    return document;
  }

  find(filter: Filter = {}, selection?: string | Row): PostgresQuery { return new PostgresQuery(this, filter, true, undefined, selection); }
  findOne(filter: Filter = {}, selection?: string | Row): PostgresQuery { return new PostgresQuery(this, filter, false, undefined, selection); }
  findById(id: string, selection?: string | Row): PostgresQuery { return this.findOne({ _id: String(id) }, selection); }
  findOneAndUpdate(filter: Filter, update: Row, options: Row = {}): PostgresQuery { return new PostgresQuery(this, filter, false, { kind: 'update', update, options }); }
  findByIdAndUpdate(id: string, update: Row, options: Row = {}): PostgresQuery { return this.findOneAndUpdate({ _id: String(id) }, update, options); }
  findOneAndDelete(filter: Filter): PostgresQuery { return new PostgresQuery(this, filter, false, { kind: 'delete' }); }
  findByIdAndDelete(id: string): PostgresQuery { return this.findOneAndDelete({ _id: String(id) }); }

  async create(value: Row): Promise<Row> {
    const document = this.applyDefaults(value);
    await getPool().query(
      `INSERT INTO "${this.collection}" (id, document, user_id, scheme_id, slug, phone, email, log_entry_id, version_number, source_url) VALUES ($1, $2::jsonb, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [document._id, JSON.stringify(this.persistable(document)), ...relationColumns(document)]
    );
    return this.hydrate(document);
  }

  async insertMany(values: Row[]): Promise<Row[]> { return Promise.all(values.map((value) => this.create(value))); }

  async updateOne(filter: Filter, update: Row, options: Row = {}): Promise<Row> {
    const result = await this.findOneAndUpdate(filter, update, { ...options, new: true });
    return { acknowledged: true, matchedCount: result ? 1 : 0, modifiedCount: result ? 1 : 0, upsertedCount: 0, upsertedId: null };
  }

  async deleteOne(filter: Filter): Promise<Row> {
    const deleted = await this.findOneAndDelete(filter);
    return { acknowledged: true, deletedCount: deleted ? 1 : 0 };
  }

  async deleteMany(filter: Filter = {}): Promise<Row> {
    return withTransaction(async (client) => {
      const { rows } = await client.query(`SELECT id, document FROM "${this.collection}" FOR UPDATE`);
      const ids = rows.filter((row) => matches({ ...row.document, _id: row.id }, filter)).map((row) => row.id);
      if (ids.length) await client.query(`DELETE FROM "${this.collection}" WHERE id = ANY($1::varchar[])`, [ids]);
      return { acknowledged: true, deletedCount: ids.length };
    });
  }

  async countDocuments(filter: Filter = {}): Promise<number> { return (await this.find(filter).lean()).length; }
  async estimatedDocumentCount(): Promise<number> {
    const { rows } = await getPool().query(`SELECT COUNT(*)::int AS count FROM "${this.collection}"`);
    return rows[0].count;
  }
  async exists(filter: Filter): Promise<Row | null> {
    const doc = await this.findOne(filter).select('_id').lean();
    return doc ? { _id: doc._id } : null;
  }

  async bulkWrite(operations: Row[]): Promise<Row> {
    let matchedCount = 0;
    let modifiedCount = 0;
    let upsertedCount = 0;
    for (const operation of operations) {
      if (operation.updateOne) {
        const result = await this.findOneAndUpdate(operation.updateOne.filter, operation.updateOne.update, { upsert: operation.updateOne.upsert, new: true });
        if (result) { modifiedCount += 1; matchedCount += 1; }
        if (!result && operation.updateOne.upsert) upsertedCount += 1;
      } else if (operation.insertOne) {
        await this.create(operation.insertOne.document);
        upsertedCount += 1;
      } else if (operation.deleteOne) {
        const result = await this.deleteOne(operation.deleteOne.filter);
        modifiedCount += result.deletedCount;
      } else {
        throw new Error('Unsupported PostgreSQL bulk operation');
      }
    }
    return { acknowledged: true, matchedCount, modifiedCount, upsertedCount };
  }

  async aggregate(pipeline: Row[]): Promise<Row[]> {
    let rows = await this.find({}).lean();
    for (const stage of pipeline) {
      if (stage.$match) rows = rows.filter((row: Row) => matches(row, stage.$match));
      else if (stage.$group) {
        const groupPath = String(stage.$group._id ?? '').replace(/^\$/, '');
        const groups = new Map<any, number>();
        for (const row of rows) {
          const key = pathValue(row, groupPath) ?? null;
          groups.set(key, (groups.get(key) ?? 0) + 1);
        }
        rows = [...groups].map(([_id, count]) => ({ _id, ...(stage.$group.count?.$sum === 1 ? { count } : {}) }));
      } else if (stage.$sort) {
        rows.sort((left: Row, right: Row) => {
          for (const [key, direction] of Object.entries(stage.$sort)) {
            const a = pathValue(left, key); const b = pathValue(right, key);
            if (a !== b) return (a < b ? -1 : 1) * Number(direction);
          }
          return 0;
        });
      } else if (stage.$limit) rows = rows.slice(0, Number(stage.$limit));
      else throw new Error('Unsupported PostgreSQL aggregate stage');
    }
    return rows;
  }

  async populate(document: Row, spec: { path: string; select?: string }): Promise<Row> {
    if (spec.path !== 'schemeId' || !document.schemeId || typeof document.schemeId !== 'string') return document;
    const { rows } = await getPool().query('SELECT id, document FROM schemes WHERE id = $1', [document.schemeId]);
    if (!rows[0]) return document;
    const scheme = project({ ...rows[0].document, _id: rows[0].id }, spec.select);
    return { ...document, schemeId: scheme };
  }
}

export function createPostgresModel(collection: string, options: PostgresModelOptions = {}): PostgresModel {
  if (!/^[a-z][a-zA-Z0-9]*$/.test(collection)) throw new Error(`Invalid PostgreSQL collection name: ${collection}`);
  return new PostgresModel(collection, options);
}

export function isPostgresObjectId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
}
