/** Cifra e decifra a cópia das vozes com a senha da pessoa (ADR-0031). A senha não é guardada. */
export interface VoiceVault {
  seal(text: string, password: string): Promise<Uint8Array>;
  /** Lança se a senha estiver errada ou o arquivo tiver sido mexido. */
  open(bytes: Uint8Array, password: string): Promise<string>;
}

/** O arquivo da cópia das vozes, escolhido nos seletores do Windows. */
export interface VoiceBackupFile {
  chooseTarget(defaultName: string): Promise<string | null>;
  chooseSource(): Promise<string | null>;
  write(path: string, bytes: Uint8Array): Promise<void>;
  read(path: string): Promise<Uint8Array>;
}
