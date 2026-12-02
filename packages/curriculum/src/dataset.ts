import { getBlock, items, lastModifyingNorm } from "./boe.js";
import { parseKeyCompetences, parseSubjects } from "./parse.js";
import { COURSE_OVERRIDES, STATE_NORMS, VARIANT_COURSES } from "./sources.js";
import type { CurriculumDataset, KeyCompetence, KnowledgeItem, Stage, Subject } from "./types.js";

/** Construye el conjunto de datos de una etapa a partir del XML consolidado del BOE. */
export function buildStateDataset(stage: Stage, xml: string): CurriculumDataset {
  const warnings: string[] = [];
  const keyCompetences = parseKeyCompetences(items(getBlock(xml, "ai")));
  const subjects = parseSubjects(items(getBlock(xml, "ai-2")), stage, warnings);
  for (const s of subjects) applyCourses(stage, s, warnings);
  fixDescriptorRefs(stage, keyCompetences, subjects, warnings);
  return {
    stage,
    norm: { ...STATE_NORMS[stage], consolidatedAsOf: lastModifyingNorm(xml) },
    keyCompetences,
    subjects,
    warnings,
  };
}

/** Completa los cursos que el anexo no indica con los del articulado. */
export function applyCourses(stage: Stage, s: Subject, warnings: string[]): void {
  const sources = new Set<string>();
  const fill = (x: { courses: number[]; variant: string }) => {
    if (x.courses.length) return;
    const byVariant = VARIANT_COURSES[stage][x.variant];
    const bySubject = COURSE_OVERRIDES[stage][s.code];
    const o = byVariant ?? bySubject;
    if (o) {
      x.courses = o.courses;
      sources.add(o.source);
    }
  };
  const walk = (k: KnowledgeItem) => {
    fill(k);
    k.children.forEach(walk);
  };
  s.criteria.forEach(fill);
  s.knowledge.forEach(walk);
  const all = new Set<number>(s.criteria.flatMap((c) => c.courses));
  if (!all.size) COURSE_OVERRIDES[stage][s.code]?.courses.forEach((n) => all.add(n));
  if (!all.size && COURSE_OVERRIDES[stage][s.code])
    sources.add(COURSE_OVERRIDES[stage][s.code]!.source);
  s.courses = [...all].sort((a, b) => a - b);
  if (sources.size) s.coursesSource = [...sources].join("; ");
  if (!s.courses.length)
    warnings.push(`${s.name}: sin cursos (los determina la comunidad autónoma)`);
}

/**
 * Erratas evidentes de la norma en las referencias a descriptores, con un único
 * descriptor posible. Solo se corrigen las que no admiten duda.
 */
const DESCRIPTOR_ERRATA: Record<Stage, Record<string, string>> = {
  ESO: { CCE3: "CCEC3" }, // Música, competencia 3: en ESO solo existe CCEC3.
  BACH: {},
};

/**
 * Comprueba que cada competencia específica remite a descriptores que existen.
 * Corrige las erratas inequívocas y aparta las dudosas en «unresolvedDescriptors»
 * para revisión humana, dejando constancia en los avisos.
 */
export function fixDescriptorRefs(
  stage: Stage,
  kcs: KeyCompetence[],
  subjects: Subject[],
  warnings: string[],
): void {
  const known = new Set(kcs.flatMap((k) => k.descriptors.map((d) => d.code)));
  for (const s of subjects) {
    for (const c of s.competences) {
      const ok: string[] = [];
      for (const code of c.descriptors) {
        const fixed = known.has(code) ? code : DESCRIPTOR_ERRATA[stage][code];
        if (fixed && known.has(fixed)) {
          if (fixed !== code)
            warnings.push(
              `${s.name}: competencia ${c.number} cita «${code}», corregido a «${fixed}» (errata de la norma)`,
            );
          ok.push(fixed);
        } else {
          (c.unresolvedDescriptors ??= []).push(code);
          warnings.push(
            `${s.name}: competencia ${c.number} cita «${code}», que no existe; pendiente de revisión`,
          );
        }
      }
      c.descriptors = [...new Set(ok)];
    }
  }
}
