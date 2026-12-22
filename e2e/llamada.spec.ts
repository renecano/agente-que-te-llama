import { expect, test, type Page } from "@playwright/test";

/** Cambia el micrófono y la voz del navegador por versiones controladas desde la prueba. */
async function vozFalsa(page: Page, { escucha = true } = {}) {
  await page.addInitScript((escucha) => {
    const w = window as unknown as Record<string, unknown>;
    w.dichas = [];
    const synth = {
      getVoices: () => [], cancel() {},
      speak(u: { text: string; onend?: () => void }) { (w.dichas as string[]).push(u.text); setTimeout(() => u.onend?.(), 10); },
    };
    Object.defineProperty(window, "speechSynthesis", { value: synth });
    w.SpeechSynthesisUtterance = class { constructor(public text: string) {} };
    class Rec {
      onresult?: (e: unknown) => void; onend?: () => void; onerror?: (e: unknown) => void;
      start() { w.rec = this; }
      abort() { if (w.rec === this) w.rec = undefined; }
    }
    w.webkitSpeechRecognition = escucha ? Rec : undefined;
    w.SpeechRecognition = escucha ? Rec : undefined;
    w.di = (t: string) => {
      const r = w.rec as Rec;
      w.rec = undefined;
      r.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true })] });
      r.onend?.();
    };
    w.falla = (error: string) => { const r = w.rec as Rec; w.rec = undefined; r.onerror?.({ error }); r.onend?.(); };
  }, escucha);
}
const di = async (page: Page, t: string) => {
  await expect(page.getByRole("status")).toHaveText("Te escucho");
  await page.evaluate((t) => (window as unknown as { di(t: string): void }).di(t), t);
};

test("timbra, lee el día, obedece por voz y cuelga", async ({ page }) => {
  await vozFalsa(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Que me llame" }).click();
  await page.getByRole("button", { name: "Contestar" }).click({ timeout: 8000 });
  await expect(page.getByLabel("Conversación")).toContainText("Tienes 4 compromisos hoy");

  await di(page, "mueve la comida con Luis a las tres");
  const agenda = page.getByRole("region", { name: "Agenda" });
  await expect(agenda.getByRole("listitem").filter({ hasText: "comida con Luis" })).toContainText("15:00");
  await expect(agenda.getByText("Se encima")).toHaveCount(0);

  await di(page, "ya pagué la luz");
  await expect(agenda.getByText("pagar la luz")).toHaveAttribute("data-hecho", "true");
  await expect(page.getByRole("row", { name: /Hablando 2/ })).toBeVisible();

  await di(page, "eso es todo, gracias");
  await expect(page.getByRole("button", { name: "Que me llame" })).toBeVisible();
  const dichas = await page.evaluate(() => (window as unknown as { dichas: string[] }).dichas);
  expect(dichas).toContain("Que tengas buen día.");

  await page.reload();
  await expect(agenda.getByRole("listitem").filter({ hasText: "comida con Luis" })).toContainText("15:00");
});

test("sin reconocimiento de voz se puede escribir", async ({ page }) => {
  await vozFalsa(page, { escucha: false });
  await page.goto("/");
  await page.getByRole("button", { name: "Marcarle yo" }).click();
  await expect(page.getByText("Este navegador no transcribe voz")).toBeVisible();
  await page.getByLabel("Escribe lo que necesitas").fill("anota comprar café");
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.getByRole("region", { name: "Agenda" })).toContainText("comprar café");
  await expect(page.getByRole("row", { name: /Escribiendo 1/ })).toBeVisible();
});

test("si niegan el micrófono lo explica y sigue por escrito", async ({ page }) => {
  await vozFalsa(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Marcarle yo" }).click();
  await expect(page.getByRole("status")).toHaveText("Te escucho");
  await page.evaluate(() => (window as unknown as { falla(e: string): void }).falla("not-allowed"));
  await expect(page.getByText("no dio permiso para usar el micrófono")).toBeVisible();
  await expect(page.getByLabel("Escribe lo que necesitas")).toBeVisible();
});

test("la página cabe a lo ancho", async ({ page }) => {
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
