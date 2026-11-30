import { v7 as uuidv7, validate, version } from "uuid";

/**
 * Identificadores UUIDv7: ordenables por tiempo y generables en el dispositivo
 * sin conexión, lo que permite crear registros offline sin colisiones.
 */
export function newId(): string {
  return uuidv7();
}

export function isId(value: unknown): value is string {
  return typeof value === "string" && validate(value) && version(value) === 7;
}
