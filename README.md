# El agente que te llama

Un agente de voz que te marca en la mañana con el resumen de tu día y al que le puedes marcar para pedirle cosas hablando. El experimento pone a prueba si la voz es mejor interfaz que el chat para ciertas tareas.

**Demo:** https://agente-que-te-llama.vercel.app

![Una llamada de ejemplo](docs/demo.gif)

## Qué funciona hoy

| Parte | Estado |
| --- | --- |
| Llamada por voz en el navegador | Funciona sin configurar nada |
| Leer el día, avisar de compromisos encimados, anotar, tachar, agendar, mover y cancelar | Funciona |
| Medir cuánto tardas hablando y cuánto escribiendo | Funciona, con los datos en tu navegador |
| Conversación con Claude | Escrita y probada con respuestas simuladas; necesita `ANTHROPIC_API_KEY` |
| Llamadas por teléfono | Escritas y probadas contra un WebSocket local; **nunca se han probado con una llamada real** porque necesitan una cuenta de Twilio |

La demo pública contesta con reglas escritas a mano, no con un modelo de lenguaje. Entiende los encargos que sugiere la página y avisa cuando no entendió.

## Probarlo en tu computadora

```bash
npm install
npm run dev
```

Abre `http://localhost:3000` en Chrome o Edge y presiona **Que me llame**. En navegadores sin reconocimiento de voz, el agente habla y tú escribes.

## Pruebas

```bash
npm test                          # reglas, agente, calendario, teléfono y seguridad
npx playwright install chromium   # solo la primera vez
npm run test:e2e                  # una llamada completa en escritorio y celular
```

Las pruebas de navegador usan un micrófono y una voz simulados.

## Cómo está hecho

```
navegador ── voz a texto ──▶ /api/agente ─────────┐
                                                  ├─▶ motor (Claude o reglas) ─▶ lib/acciones.ts
teléfono ─▶ Twilio ─ WebSocket ─▶ /api/telefono/ws ┘
                         ▲
cron diario ─▶ /api/cron/llamada
```

- `lib/acciones.ts` tiene todo lo que el agente puede hacer. Los dos motores pasan por ahí y cada dato se valida antes de tocar la agenda.
- `lib/agente/claude.ts` conversa con Claude; `lib/agente/demo.ts` son las reglas de la demo.
- `lib/relay.ts` lleva una llamada telefónica: interrupciones, PIN y despedida.
- `lib/voz.ts` escucha y habla en el navegador.

Usa la API de mensajes de Claude con esfuerzo bajo, porque en una llamada pesa más contestar pronto. El modelo es `claude-opus-5-6`, que requiere retención de datos de 30 días; se cambia con `MODELO`. Si el modelo rechaza una petición por seguridad, la API la reintenta con otro modelo.

## Encender Claude

1. Agrega `ANTHROPIC_API_KEY` y un `CODIGO_ACCESO` largo en Vercel, y vuelve a desplegar.
2. Abre `https://tu-app.vercel.app/#codigo=TU_CODIGO`.

Sin el código, la web sigue usando las reglas. Así nadie gasta tu saldo.

## Encender el teléfono

Todo esto cuesta dinero, así que viene apagado.

1. Abre una cuenta de [Twilio](https://www.twilio.com), compra un número con voz y acepta los términos de IA en *Voice > Privacy & Security* (ConversationRelay los exige).
2. Crea una base de Upstash Redis desde el Marketplace de Vercel.
3. Llena las variables de [`.env.example`](.env.example) en Vercel y vuelve a desplegar.
4. En Twilio, apunta el número a `https://tu-app.vercel.app/api/telefono/voz?tipo=entrante` con método POST.
5. Márcale. Cuando te convenza, pon `LLAMADAS_ACTIVAS=si` para que te llame en la mañana.

**Costo.** Según las [tarifas de Twilio para México](https://www.twilio.com/en-us/voice/pricing/mx) consultadas en diciembre de 2026: número local, 6.25 USD al mes; llamada a celular, 0.0473 USD por minuto; ConversationRelay, 0.07 USD por minuto. Una llamada diaria de tres minutos sale en unos 17 USD al mes, más lo que cobre Claude.

**Horario.** `vercel.json` programa la llamada a las 13:00 UTC, las 7:00 en el centro de México. En el plan Hobby, Vercel la dispara en cualquier momento de esa hora, entre 7:00 y 7:59.

## Seguridad

- Las rutas del teléfono rechazan todo lo que no venga firmado por Twilio.
- Solo contesta a `MI_TELEFONO`. Como el identificador de llamadas se puede falsificar, usa también `PIN_TELEFONO`.
- Si contesta el buzón de voz, cuelga sin leer la agenda.
- El cron exige `CRON_SECRET` y llama como máximo una vez al día.
- Cancelar un compromiso requiere que lo confirmes.

## Límites conocidos

- El calendario de Google se lee por iCal y es de solo lectura. Lo que agendas hablando se guarda aparte. Los eventos de todo el día se omiten.
- Una hora en un pendiente es solo una nota: el agente no te vuelve a llamar a esa hora.
- En el navegador hay que presionar **Interrumpir** para cortarlo. Por teléfono basta con hablar.
- Chrome manda el audio a Google para transcribirlo.
- Una llamada dura cinco minutos como máximo.
- La comparación entre voz y texto mide solo el tiempo. Las dos opciones tardan distinto según la persona, así que hacen falta varios encargos iguales en cada una.

## Despliegue

La app corre en [Vercel](https://vercel.com). Cada cambio en `main` se despliega solo. Los WebSockets requieren Fluid compute, que viene activo en proyectos nuevos.
