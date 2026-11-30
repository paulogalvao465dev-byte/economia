export interface NotifySettings {
  ativo: boolean; horario: string;
  ntfyAtivo: boolean; ntfyServidor: string; ntfyTopico: string;
  whatsAppAtivo: boolean; whatsAppTelefone: string; whatsAppChave: string | null;
  pushAtivo: boolean; enviarSemNovidades: boolean; ultimoEnvio: string | null;
}
export interface Digest { titulo: string; linhas: string[]; vazio: boolean; texto: string; }
export interface PushSub { id: number; endpoint: string; p256dh: string; auth: string; }
export interface PushInfo { publica: string; privada: string; assinaturas: PushSub[]; }

/** Tudo que um canal precisa para decidir e enviar. */
export interface Ctx { settings: NotifySettings; digest: Digest; push?: PushInfo; }

/** Novo canal = implementar esta interface e registrar em dispatcher.ts. */
export interface Channel {
  name: string;
  enabled(c: Ctx): boolean;
  send(c: Ctx): Promise<void>;
}
