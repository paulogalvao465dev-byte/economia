export interface NotifySettings {
  ativo: boolean; horario: string;
  ntfyAtivo: boolean; ntfyServidor: string; ntfyTopico: string;
  whatsAppAtivo: boolean; whatsAppTelefone: string; whatsAppChave: string | null;
  enviarSemNovidades: boolean; ultimoEnvio: string | null;
}
export interface Digest { titulo: string; linhas: string[]; vazio: boolean; texto: string; }

/** Novo canal (ex.: Web Push no app) = implementar esta interface e registrar em dispatcher.ts. */
export interface Channel {
  name: string;
  enabled(s: NotifySettings): boolean;
  send(s: NotifySettings, d: Digest): Promise<void>;
}
