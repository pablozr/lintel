export interface Clock {
  /** Data e hora atual em ISO 8601. */
  now(): string;
}

export interface IdGenerator {
  newId(): string;
}
