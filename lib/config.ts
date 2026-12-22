import { timingSafeEqual } from "node:crypto";
import { ZONA_POR_DEFECTO } from "./tiempo";

const env = (k: string) => process.env[k]?.trim() || undefined;

export const zona = () => env("ZONA_HORARIA") ?? ZONA_POR_DEFECTO;
export const hayClaude = () => Boolean(env("ANTHROPIC_API_KEY"));

export function iguales(a: string | null | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Cada turno con Claude cuesta dinero, así que en la web abierta solo se usa
 * con el código de acceso. Sin código, contesta el motor de demostración.
 */
export const webConClaude = (codigo: string | null) => hayClaude() && iguales(codigo, env("CODIGO_ACCESO"));

const OBLIGATORIAS = ["ANTHROPIC_API_KEY", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_NUMERO", "MI_TELEFONO", "URL_PUBLICA"] as const;

export type Telefono = {
  sid: string; token: string; numero: string; mio: string; url: string; pin?: string; voz?: string; idioma: string;
};

export function faltantesDeTelefono(): string[] {
  const f: string[] = OBLIGATORIAS.filter((k) => !env(k));
  if (!credencialesRedis()) f.push("UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN");
  return f;
}

export function telefono(): Telefono | null {
  if (faltantesDeTelefono().length) return null;
  return {
    sid: env("TWILIO_ACCOUNT_SID")!,
    token: env("TWILIO_AUTH_TOKEN")!,
    numero: env("TWILIO_NUMERO")!,
    mio: env("MI_TELEFONO")!,
    url: env("URL_PUBLICA")!.replace(/\/+$/, ""),
    pin: env("PIN_TELEFONO"),
    voz: env("TWILIO_VOZ"),
    idioma: env("TWILIO_IDIOMA") ?? "es-MX",
  };
}

/** Marcar cuesta dinero: hace falta encenderlo a propósito, aunque todo lo demás esté configurado. */
export const llamadasActivas = () => env("LLAMADAS_ACTIVAS") === "si";

export function credencialesRedis(): { url: string; token: string } | null {
  const url = env("UPSTASH_REDIS_REST_URL") ?? env("KV_REST_API_URL");
  const token = env("UPSTASH_REDIS_REST_TOKEN") ?? env("KV_REST_API_TOKEN");
  return url && token ? { url, token } : null;
}
