export type Stage = "ESO" | "BACH";

export interface NormMeta {
  officialId: string; // BOE-A-2022-4975
  rank: "real_decreto" | "decreto" | "orden";
  number: string; // 217/2022
  title: string;
  journal: "BOE" | "DOCM";
  publishedOn: string; // YYYY-MM-DD
  effectiveFrom: string;
  url: string;
  consolidatedAsOf: string; // id de la última norma que modifica el texto
}

export interface KeyCompetence {
  code: string; // CCL
  name: string;
  description: string;
  descriptors: { code: string; text: string }[];
}

export interface SpecificCompetence {
  number: number;
  statement: string;
  description: string;
  descriptors: string[]; // códigos: STEM1, CD2, CPSAA1.1…
  /** Códigos citados por la norma que no existen en su perfil de salida (erratas por revisar). */
  unresolvedDescriptors?: string[];
}

export interface Criterion {
  code: string; // 1.1
  competence: number;
  text: string;
  courseGroup: string;
  variant: string;
  courses: number[];
}

export interface KnowledgeItem {
  level: 1 | 2 | 3 | 4;
  code: string | null;
  /** Texto explicativo bajo el título de un bloque o apartado. */
  description?: string;
  text: string;
  courseGroup: string;
  variant: string;
  courses: number[];
  children: KnowledgeItem[];
}

export interface Subject {
  code: string;
  name: string;
  courses: number[];
  /** De dónde salen los cursos cuando el anexo no los indica (artículo del real decreto). */
  coursesSource?: string;
  introduction: string;
  competences: SpecificCompetence[];
  criteria: Criterion[];
  knowledge: KnowledgeItem[];
}

export interface CurriculumDataset {
  stage: Stage;
  norm: NormMeta;
  keyCompetences: KeyCompetence[];
  subjects: Subject[];
  warnings: string[];
}
