import type { Db } from '../db';
import { to_array } from '../linked_list';
import type { StageCounts } from './stages';

export interface StageProgress {
  stage_id: number;
  stage_name: string;
  category_id: number;
  category_name: string;
  position: number;
  quota: number;
  pass_score: number;
  counts: StageCounts;
  approved: number;
  full: boolean;
  progress_pct: number;
}

export interface CategoryOverview {
  category_id: number;
  category_name: string;
  event_id: number;
  counts: StageCounts;
}

export interface Overview {
  totals: StageCounts;
  by_category: CategoryOverview[];
  by_stage: StageProgress[];
}

function empty(): StageCounts {
  return { pending: 0, approved: 0, rejected: 0, withdrawn: 0, total: 0 };
}

function add(target: StageCounts, source: StageCounts): void {
  target.pending += source.pending;
  target.approved += source.approved;
  target.rejected += source.rejected;
  target.withdrawn += source.withdrawn;
  target.total += source.total;
}

export function overview(db: Db): Overview {
  const rows = db
    .prepare(
      `SELECT stage_id, status, COUNT(*) AS n FROM applicant
       WHERE deleted_at IS NULL GROUP BY stage_id, status`,
    )
    .all() as unknown as Array<{ stage_id: number; status: keyof StageCounts; n: number }>;
  const by_stage_counts = new Map<number, StageCounts>();
  for (const row of rows) {
    const counts = by_stage_counts.get(row.stage_id) ?? empty();
    counts[row.status] += row.n;
    counts.total += row.n;
    by_stage_counts.set(row.stage_id, counts);
  }

  const categories = db
    .prepare('SELECT id, event_id, name FROM talent_category ORDER BY id')
    .all() as unknown as Array<{ id: number; event_id: number; name: string }>;

  const totals = empty();
  const by_category: CategoryOverview[] = [];
  const by_stage: StageProgress[] = [];

  for (const category of categories) {
    const category_counts = empty();
    for (const stage of to_array(db, 'stage', category.id)) {
      const counts = by_stage_counts.get(stage.id) ?? empty();
      add(category_counts, counts);
      const quota = stage.quota as number;
      by_stage.push({
        stage_id: stage.id,
        stage_name: stage.name as string,
        category_id: category.id,
        category_name: category.name,
        position: stage.position,
        quota,
        pass_score: stage.pass_score as number,
        counts,
        approved: counts.approved,
        full: counts.approved >= quota,
        progress_pct: quota === 0 ? 100 : Math.min(100, Math.round((counts.approved / quota) * 100)),
      });
    }
    add(totals, category_counts);
    by_category.push({
      category_id: category.id,
      category_name: category.name,
      event_id: category.event_id,
      counts: category_counts,
    });
  }
  return { totals, by_category, by_stage };
}
