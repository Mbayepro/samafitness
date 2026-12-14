/**
 * Configuration partagée de la campagne officielle de recrutement Samba Fitness.
 * Date limite stricte : 20 Décembre 2026 à 23h59:59 (Heure de Dakar / UTC).
 */
export const RECRUITMENT_DEADLINE_ISO = "2026-12-20T23:59:59Z";
export const RECRUITMENT_DEADLINE_MS = Date.parse(RECRUITMENT_DEADLINE_ISO);

export function isRecruitmentOpen(nowMs: number = Date.now()): boolean {
  return nowMs <= RECRUITMENT_DEADLINE_MS;
}
