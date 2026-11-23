import { lazy } from "react"

/** ADR-0044: the owner's application (CampusEquip-experience.zip) is integrated in src/campusequip/. */
export const CAMPUSEQUIP_READY = true

/** Loaded on demand: the experience (code, data and styles) never weighs on the rest of the application. */
export const CampusEquipPage = lazy(() => import("./CampusEquipPage"))

/** #/campusequip and #/campusequip/<step> (1 to 13: part 1, part 2, then the proofs). */
export function stepFrom(hash: string): number | null {
  const match = /^#\/campusequip(?:\/([1-9]|1[0-3]))?$/.exec(hash)
  return match ? Number(match[1] ?? 1) : null
}
