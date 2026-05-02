/**
 * Expand quiz target_batches to a list of batch codes.
 * BX -> B1,B2,B3,B4; BY -> B5..B8; BZ -> B9..B12; comma-separated left as-is.
 */
export function resolveTargetBatches(targetBatches: string): string[] {
  const v = (targetBatches || '*').trim();
  if (v === '*') return ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'B11', 'B12'];
  if (v === 'BX') return ['B1', 'B2', 'B3', 'B4'];
  if (v === 'BY') return ['B5', 'B6', 'B7', 'B8'];
  if (v === 'BZ') return ['B9', 'B10', 'B11', 'B12'];
  return v.split(',').map((s) => s.trim()).filter(Boolean);
}

export function studentMatchesQuizTarget(
  studentYear: number,
  studentSemester: number,
  studentBatch: string,
  targetYears: string,
  targetSemesters: string,
  targetBatches: string
): boolean {
  if (targetYears !== '*') {
    const years = targetYears.split(',').map((s) => s.trim()).filter(Boolean);
    if (!years.includes(String(studentYear))) return false;
  }
  if (targetSemesters !== '*') {
    const sems = targetSemesters.split(',').map((s) => s.trim()).filter(Boolean);
    if (!sems.includes(String(studentSemester))) return false;
  }
  if (targetBatches !== '*') {
    const allowed = resolveTargetBatches(targetBatches);
    if (!allowed.includes(studentBatch)) return false;
  }
  return true;
}
