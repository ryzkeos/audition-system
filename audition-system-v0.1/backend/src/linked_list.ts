import { transaction, type Db } from './db';
import { AppError, not_found } from './errors';

export type ListKind = 'stage' | 'applicant';

const SPEC = {
  stage: { table: 'stage', scope: 'category_id' },
  applicant: { table: 'applicant', scope: 'stage_id' },
} as const;

interface RawNode {
  id: number;
  prev_id: number | null;
  next_id: number | null;
  scope: number;
}

export type ListRow = Record<string, unknown> & {
  id: number;
  prev_id: number | null;
  next_id: number | null;
  position: number;
};

export interface MoveResult {
  from: ListRow[];
  to: ListRow[];
}

function corrupt(kind: ListKind, scope_id: number, why: string): AppError {
  return new AppError(
    409,
    'list_corrupt',
    `${kind} list ${scope_id} is corrupt (${why}). run verify_links to inspect it`,
  );
}

function get_node(db: Db, kind: ListKind, id: number): RawNode {
  const { table, scope } = SPEC[kind];
  const row = db
    .prepare(
      `SELECT id, prev_id, next_id, ${scope} AS scope FROM ${table} WHERE id = ? AND deleted_at IS NULL`,
    )
    .get(id) as unknown as RawNode | undefined;
  if (!row) throw not_found(kind);
  return row;
}

function load_scope(db: Db, kind: ListKind, scope_id: number): RawNode[] {
  const { table, scope } = SPEC[kind];
  return db
    .prepare(
      `SELECT id, prev_id, next_id, ${scope} AS scope FROM ${table}
       WHERE ${scope} = ? AND deleted_at IS NULL ORDER BY id`,
    )
    .all(scope_id) as unknown as RawNode[];
}

function walk(kind: ListKind, scope_id: number, nodes: RawNode[]): RawNode[] {
  if (nodes.length === 0) return [];
  const by_id = new Map(nodes.map((n) => [n.id, n]));
  const heads = nodes.filter((n) => n.prev_id === null);
  if (heads.length === 0) throw corrupt(kind, scope_id, 'no head');
  if (heads.length > 1) throw corrupt(kind, scope_id, 'multiple heads');

  const ordered: RawNode[] = [];
  const seen = new Set<number>();
  let current: RawNode | undefined = heads[0];
  while (current) {
    if (seen.has(current.id)) throw corrupt(kind, scope_id, 'loop');
    seen.add(current.id);
    ordered.push(current);
    if (current.next_id === null) break;
    current = by_id.get(current.next_id);
    if (!current) throw corrupt(kind, scope_id, 'dangling next_id');
  }
  if (ordered.length !== nodes.length) throw corrupt(kind, scope_id, 'unreachable nodes');
  return ordered;
}

function chain(db: Db, kind: ListKind, scope_id: number, exclude_id?: number): RawNode[] {
  const nodes = load_scope(db, kind, scope_id).filter((n) => n.id !== exclude_id);
  return walk(kind, scope_id, nodes);
}

function set_prev(db: Db, kind: ListKind, id: number, prev_id: number | null): void {
  db.prepare(`UPDATE ${SPEC[kind].table} SET prev_id = ? WHERE id = ?`).run(prev_id, id);
}

function set_next(db: Db, kind: ListKind, id: number, next_id: number | null): void {
  db.prepare(`UPDATE ${SPEC[kind].table} SET next_id = ? WHERE id = ?`).run(next_id, id);
}

function detach(db: Db, kind: ListKind, node: RawNode): void {
  if (node.prev_id !== null) set_next(db, kind, node.prev_id, node.next_id);
  if (node.next_id !== null) set_prev(db, kind, node.next_id, node.prev_id);
  set_prev(db, kind, node.id, null);
  set_next(db, kind, node.id, null);
}

function place(
  db: Db,
  kind: ListKind,
  scope_id: number,
  id: number,
  position: number | null,
): void {
  const node = get_node(db, kind, id);
  if (node.scope !== scope_id) {
    throw new AppError(400, 'wrong_list', `${kind} ${id} does not belong to list ${scope_id}`);
  }
  if (node.prev_id !== null || node.next_id !== null) {
    throw new AppError(409, 'already_linked', `${kind} ${id} is already linked, unlink it first`);
  }
  const ordered = chain(db, kind, scope_id, id);
  const slot = position ?? ordered.length + 1;
  if (!Number.isInteger(slot) || slot < 1 || slot > ordered.length + 1) {
    throw new AppError(
      400,
      'invalid_position',
      `position must be a whole number from 1 to ${ordered.length + 1}`,
    );
  }
  const prev = slot > 1 ? ordered[slot - 2] : undefined;
  const next = slot <= ordered.length ? ordered[slot - 1] : undefined;
  if (prev) set_next(db, kind, prev.id, id);
  if (next) set_prev(db, kind, next.id, id);
  set_prev(db, kind, id, prev?.id ?? null);
  set_next(db, kind, id, next?.id ?? null);
}

function assert_target(db: Db, kind: ListKind, target_scope_id: number): void {
  const sql =
    kind === 'applicant'
      ? 'SELECT id FROM stage WHERE id = ? AND deleted_at IS NULL'
      : 'SELECT id FROM talent_category WHERE id = ?';
  if (!db.prepare(sql).get(target_scope_id)) {
    throw new AppError(404, 'target_not_found', `target list ${target_scope_id} not found`);
  }
}

function retarget(db: Db, kind: ListKind, id: number, target_scope_id: number): void {
  if (kind === 'applicant') {
    db.prepare(
      `UPDATE applicant
       SET stage_id = ?, category_id = (SELECT category_id FROM stage WHERE id = ?)
       WHERE id = ?`,
    ).run(target_scope_id, target_scope_id, id);
    return;
  }
  db.prepare('UPDATE stage SET category_id = ? WHERE id = ?').run(target_scope_id, id);
  db.prepare('UPDATE applicant SET category_id = ? WHERE stage_id = ?').run(target_scope_id, id);
}

export function to_array(db: Db, kind: ListKind, scope_id: number): ListRow[] {
  const { table, scope } = SPEC[kind];
  const rows = db
    .prepare(`SELECT * FROM ${table} WHERE ${scope} = ? AND deleted_at IS NULL`)
    .all(scope_id) as unknown as Array<Record<string, unknown> & { id: number }>;
  const by_id = new Map(rows.map((r) => [r.id, r]));
  const raw: RawNode[] = rows.map((r) => ({
    id: r.id,
    prev_id: r.prev_id as number | null,
    next_id: r.next_id as number | null,
    scope: scope_id,
  }));
  return walk(kind, scope_id, raw).map((node, index) => ({
    ...(by_id.get(node.id) as Record<string, unknown> & { id: number }),
    prev_id: node.prev_id,
    next_id: node.next_id,
    position: index + 1,
  }));
}

export function insert_tail(db: Db, kind: ListKind, scope_id: number, id: number): ListRow[] {
  return transaction(db, () => {
    place(db, kind, scope_id, id, null);
    return to_array(db, kind, scope_id);
  });
}

export function insert_at(
  db: Db,
  kind: ListKind,
  scope_id: number,
  id: number,
  position: number,
): ListRow[] {
  return transaction(db, () => {
    place(db, kind, scope_id, id, position);
    return to_array(db, kind, scope_id);
  });
}

export function unlink(db: Db, kind: ListKind, id: number): ListRow[] {
  return transaction(db, () => {
    const node = get_node(db, kind, id);
    detach(db, kind, node);
    db.prepare(
      `UPDATE ${SPEC[kind].table} SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
    ).run(id);
    return to_array(db, kind, node.scope);
  });
}

export function move_within_list(
  db: Db,
  kind: ListKind,
  id: number,
  position: number,
): ListRow[] {
  return transaction(db, () => {
    const node = get_node(db, kind, id);
    detach(db, kind, node);
    place(db, kind, node.scope, id, position);
    return to_array(db, kind, node.scope);
  });
}

export function move_to_list(
  db: Db,
  kind: ListKind,
  id: number,
  target_scope_id: number,
  position: number | null = null,
): MoveResult {
  return transaction(db, () => {
    const node = get_node(db, kind, id);
    if (node.scope === target_scope_id) {
      detach(db, kind, node);
      place(db, kind, target_scope_id, id, position);
      const items = to_array(db, kind, target_scope_id);
      return { from: items, to: items };
    }
    assert_target(db, kind, target_scope_id);
    detach(db, kind, node);
    retarget(db, kind, id, target_scope_id);
    place(db, kind, target_scope_id, id, position);
    return {
      from: to_array(db, kind, node.scope),
      to: to_array(db, kind, target_scope_id),
    };
  });
}

export type LinkIssueCode =
  | 'self_link'
  | 'dangling_prev'
  | 'dangling_next'
  | 'broken_link'
  | 'duplicate_prev'
  | 'duplicate_next'
  | 'no_head'
  | 'multiple_heads'
  | 'no_tail'
  | 'multiple_tails'
  | 'loop'
  | 'unreachable';

export interface LinkIssue {
  code: LinkIssueCode;
  node_id: number | null;
  detail: string;
}

export interface ListReport {
  kind: ListKind;
  scope_id: number;
  node_count: number;
  ok: boolean;
  issues: LinkIssue[];
}

export interface LinkReport {
  ok: boolean;
  checked_at: string;
  issue_count: number;
  lists: ListReport[];
}

function check_group(kind: ListKind, scope_id: number, nodes: RawNode[]): ListReport {
  const issues: LinkIssue[] = [];
  const add = (code: LinkIssueCode, node_id: number | null, detail: string) =>
    issues.push({ code, node_id, detail });
  const by_id = new Map(nodes.map((n) => [n.id, n]));

  for (const node of nodes) {
    if (node.prev_id === node.id || node.next_id === node.id) {
      add('self_link', node.id, `node ${node.id} points to itself`);
      continue;
    }
    if (node.next_id !== null) {
      const target = by_id.get(node.next_id);
      if (!target) {
        add('dangling_next', node.id, `next_id ${node.next_id} is not a live node of this list`);
      } else if (target.prev_id !== node.id) {
        add('broken_link', node.id, `next is ${target.id} but its prev_id is ${target.prev_id}`);
      }
    }
    if (node.prev_id !== null) {
      const target = by_id.get(node.prev_id);
      if (!target) {
        add('dangling_prev', node.id, `prev_id ${node.prev_id} is not a live node of this list`);
      } else if (target.next_id !== node.id) {
        add('broken_link', node.id, `prev is ${target.id} but its next_id is ${target.next_id}`);
      }
    }
  }

  const duplicates = (pick: (n: RawNode) => number | null, code: LinkIssueCode, label: string) => {
    const owners = new Map<number, number[]>();
    for (const node of nodes) {
      const target = pick(node);
      if (target === null) continue;
      owners.set(target, [...(owners.get(target) ?? []), node.id]);
    }
    for (const [target, ids] of owners) {
      if (ids.length > 1) add(code, target, `${label} ${target} is used by nodes ${ids.join(', ')}`);
    }
  };
  duplicates((n) => n.next_id, 'duplicate_next', 'next_id');
  duplicates((n) => n.prev_id, 'duplicate_prev', 'prev_id');

  const heads = nodes.filter((n) => n.prev_id === null);
  const tails = nodes.filter((n) => n.next_id === null);
  if (nodes.length > 0) {
    if (heads.length === 0) add('no_head', null, 'no node has an empty prev_id');
    if (heads.length > 1) {
      add('multiple_heads', null, `nodes ${heads.map((n) => n.id).join(', ')} all have an empty prev_id`);
    }
    if (tails.length === 0) add('no_tail', null, 'no node has an empty next_id');
    if (tails.length > 1) {
      add('multiple_tails', null, `nodes ${tails.map((n) => n.id).join(', ')} all have an empty next_id`);
    }

    const visited = new Set<number>();
    let current: RawNode | undefined = heads[0] ?? nodes[0];
    while (current) {
      if (visited.has(current.id)) {
        add('loop', current.id, `the chain returns to node ${current.id}`);
        break;
      }
      visited.add(current.id);
      current = current.next_id === null ? undefined : by_id.get(current.next_id);
    }
    if (visited.size < nodes.length) {
      const missing = nodes.filter((n) => !visited.has(n.id)).map((n) => n.id);
      add('unreachable', null, `nodes ${missing.join(', ')} cannot be reached from the head`);
    }
  }

  return { kind, scope_id, node_count: nodes.length, ok: issues.length === 0, issues };
}

export function verify_links(db: Db): LinkReport {
  const lists: ListReport[] = [];
  for (const kind of ['stage', 'applicant'] as const) {
    const { table, scope } = SPEC[kind];
    const rows = db
      .prepare(
        `SELECT id, prev_id, next_id, ${scope} AS scope FROM ${table}
         WHERE deleted_at IS NULL ORDER BY ${scope}, id`,
      )
      .all() as unknown as RawNode[];
    const groups = new Map<number, RawNode[]>();
    for (const row of rows) groups.set(row.scope, [...(groups.get(row.scope) ?? []), row]);
    for (const [scope_id, nodes] of groups) lists.push(check_group(kind, scope_id, nodes));
  }
  const issue_count = lists.reduce((sum, l) => sum + l.issues.length, 0);
  return { ok: issue_count === 0, checked_at: new Date().toISOString(), issue_count, lists };
}
