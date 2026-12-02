import type { NormMeta, Stage } from "./types.js";

/** Normas estatales de referencia. Metadatos comprobados en boe.es. */
export const STATE_NORMS: Record<Stage, Omit<NormMeta, "consolidatedAsOf">> = {
  ESO: {
    officialId: "BOE-A-2022-4975",
    rank: "real_decreto",
    number: "217/2022",
    title:
      "Real Decreto 217/2022, de 29 de marzo, por el que se establece la ordenación y las enseñanzas mínimas de la Educación Secundaria Obligatoria",
    journal: "BOE",
    publishedOn: "2022-03-30",
    effectiveFrom: "2022-03-31",
    url: "https://www.boe.es/eli/es/rd/2022/03/29/217/con",
  },
  BACH: {
    officialId: "BOE-A-2022-5521",
    rank: "real_decreto",
    number: "243/2022",
    title:
      "Real Decreto 243/2022, de 5 de abril, por el que se establecen la ordenación y las enseñanzas mínimas del Bachillerato",
    journal: "BOE",
    publishedOn: "2022-04-06",
    effectiveFrom: "2022-04-07",
    url: "https://www.boe.es/eli/es/rd/2022/04/05/243/con",
  },
};

/**
 * Cursos de las materias cuyo Anexo II no los indica. Tomados del articulado:
 *   RD 217/2022, arts. 8 (1.º a 3.º), 9 (4.º) y 10.
 *   RD 243/2022, arts. 9 (comunes), 10 a 13 (modalidades).
 * Las materias que no figuran aquí (p. ej., Educación en Valores Cívicos y
 * Éticos, «en algún curso de la etapa») quedan sin curso: lo fija cada comunidad.
 */
export const COURSE_OVERRIDES: Record<
  Stage,
  Record<string, { courses: number[]; source: string }>
> = {
  ESO: {
    "educacion-plastica-visual-y-audiovisual": {
      courses: [1, 2, 3],
      source: "RD 217/2022, art. 8.1",
    },
    "tecnologia-y-digitalizacion": { courses: [1, 2, 3], source: "RD 217/2022, art. 8.1" },
    "segunda-lengua-extranjera": { courses: [1, 2, 3, 4], source: "RD 217/2022, arts. 8.4 y 9.2" },
    digitalizacion: { courses: [4], source: "RD 217/2022, art. 9.2" },
    "economia-y-emprendimiento": { courses: [4], source: "RD 217/2022, art. 9.2" },
    "expresion-artistica": { courses: [4], source: "RD 217/2022, art. 9.2" },
    "formacion-y-orientacion-personal-y-profesional": {
      courses: [4],
      source: "RD 217/2022, art. 9.2",
    },
    latin: { courses: [4], source: "RD 217/2022, art. 9.2" },
    tecnologia: { courses: [4], source: "RD 217/2022, art. 9.2" },
  },
  BACH: Object.fromEntries([
    ...[
      ["educacion-fisica", "art. 9.1"],
      ["filosofia", "art. 9.1"],
      ["cultura-audiovisual", "arts. 10.2 y 10.4"],
      ["proyectos-artisticos", "art. 10.2"],
      ["volumen", "art. 10.2"],
      ["lenguaje-y-practica-musical", "art. 10.4"],
      ["biologia-geologia-y-ciencias-ambientales", "art. 11.1"],
      ["fisica-y-quimica", "art. 11.1"],
      ["matematicas-generales", "art. 12.1"],
      ["economia-emprendimiento-y-actividad-empresarial", "art. 12.1"],
      ["economia", "art. 13.1"],
      ["historia-del-mundo-contemporaneo", "art. 13.1"],
      ["literatura-universal", "art. 13.1"],
    ].map(([code, art]) => [code!, { courses: [1], source: `RD 243/2022, ${art}` }]),
    ...[
      ["historia-de-espana", "art. 9.2"],
      ["historia-de-la-filosofia", "art. 9.2"],
      ["diseno", "art. 10.3"],
      ["fundamentos-artisticos", "art. 10.3"],
      ["tecnicas-de-expresion-grafico-plastica", "art. 10.3"],
      ["historia-de-la-musica-y-de-la-danza", "art. 10.5"],
      ["literatura-dramatica", "art. 10.5"],
      ["biologia", "art. 11.2"],
      ["fisica", "art. 11.2"],
      ["geologia-y-ciencias-ambientales", "art. 11.2"],
      ["quimica", "art. 11.2"],
      ["ciencias-generales", "art. 12.2"],
      ["movimientos-culturales-y-artisticos", "art. 12.2"],
      ["empresa-y-diseno-de-modelos-de-negocio", "art. 13.2"],
      ["geografia", "art. 13.2"],
      ["historia-del-arte", "art. 13.2"],
    ].map(([code, art]) => [code!, { courses: [2], source: `RD 243/2022, ${art}` }]),
  ]),
};

/** Variantes dentro de una materia cuyo curso fija el articulado. */
export const VARIANT_COURSES: Record<
  Stage,
  Record<string, { courses: number[]; source: string }>
> = {
  ESO: {
    "Matemáticas A": { courses: [4], source: "RD 217/2022, art. 9.1.e" },
    "Matemáticas B": { courses: [4], source: "RD 217/2022, art. 9.1.e" },
  },
  BACH: {},
};
