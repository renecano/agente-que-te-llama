# El agente que te llama (the agent that calls you)

A voice agent that calls you in the morning with a summary of your day, and that you can call to ask for things by speaking. The experiment tests whether voice is a better interface than chat for certain tasks. The agent speaks Spanish.

**Demo:** https://agente-que-te-llama.vercel.app

![A sample call](docs/demo.gif)

## What works today

| Part | Status |
| --- | --- |
| Voice call in the browser | Works with no setup |
| Reading the day, warning about overlapping appointments, adding and checking off to-dos, scheduling, moving and canceling | Works |
| Measuring how long you take speaking and typing | Works, with the data in your browser |
| Conversation with Claude | Written and tested with simulated responses; needs `ANTHROPIC_API_KEY` |
| Phone calls | Written and tested against a local WebSocket; **never tested with a real call**, because they need a Twilio account |

The public demo replies with hand-written rules, not with a language model. It understands the requests the page suggests and says so when it didn't understand.

## Try it on your computer

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in Chrome or Edge and press **Que me llame** (call me). In browsers without speech recognition, the agent speaks and you type.

## Tests

```bash
npm test                          # rules, agent, calendar, phone and security
npx playwright install chromium   # first time only
npm run test:e2e                  # a full call on desktop and mobile
```

The browser tests use a simulated microphone and voice.

## How it is built

```
browser ── speech to text ──▶ /api/agente ────────┐
                                                  ├─▶ engine (Claude or rules) ─▶ lib/acciones.ts
phone ─▶ Twilio ─ WebSocket ─▶ /api/telefono/ws ──┘
                         ▲
daily cron ─▶ /api/cron/llamada
```

- `lib/acciones.ts` holds everything the agent can do. Both engines go through it, and every value is validated before touching the schedule.
- `lib/agente/claude.ts` talks to Claude; `lib/agente/demo.ts` is the demo's rules.
- `lib/relay.ts` runs a phone call: interruptions, PIN and goodbye.
- `lib/voz.ts` listens and speaks in the browser.

It uses Claude's Messages API with low effort, because answering quickly matters more in a call. The model is `claude-opus-5-6`, which requires 30-day data retention; change it with `MODELO`. If the model refuses a request for safety reasons, the API retries it with another model.

## Turn on Claude

1. Add `ANTHROPIC_API_KEY` and a long `CODIGO_ACCESO` (access code) in Vercel, and redeploy.
2. Open `https://your-app.vercel.app/#codigo=YOUR_CODE`.

Without the code, the page keeps using the rules. That way nobody spends your credit.

## Turn on the phone

All of this costs money, so it is off by default.

1. Open a [Twilio](https://www.twilio.com) account, buy a voice-enabled number and accept the AI terms in *Voice > Privacy & Security* (ConversationRelay requires them).
2. Create an Upstash Redis database from the Vercel Marketplace.
3. Fill in the variables from [`.env.example`](.env.example) in Vercel and redeploy.
4. In Twilio, point the number to `https://your-app.vercel.app/api/telefono/voz?tipo=entrante` with the POST method.
5. Call it. When you are happy with it, set `LLAMADAS_ACTIVAS=si` so that it calls you in the morning.

**Cost.** According to [Twilio's rates for Mexico](https://www.twilio.com/en-us/voice/pricing/mx) checked in December 2026: local number, 6.25 USD a month; call to a mobile phone, 0.0473 USD per minute; ConversationRelay, 0.07 USD per minute. One three-minute call a day comes to about 17 USD a month, plus whatever Claude charges.

**Schedule.** `vercel.json` schedules the call at 13:00 UTC, 7:00 in central Mexico. On the Hobby plan, Vercel triggers it at any point within that hour, between 7:00 and 7:59.

## Security

- The phone routes reject anything not signed by Twilio.
- It only answers `MI_TELEFONO` (my phone). Since caller ID can be spoofed, use `PIN_TELEFONO` as well.
- If voicemail picks up, it hangs up without reading the schedule.
- The cron job requires `CRON_SECRET` and calls at most once a day.
- Canceling an appointment requires your confirmation.

## Known limits

- Google Calendar is read through iCal and is read-only. What you schedule by voice is stored separately. All-day events are skipped.
- A time on a to-do is just a note: the agent does not call you back at that time.
- In the browser you have to press **Interrumpir** (interrupt) to cut it off. On the phone, speaking is enough.
- Chrome sends the audio to Google for transcription.
- A call lasts five minutes at most.
- The comparison between voice and text only measures time. Both options vary by person, so you need several identical requests in each.

## Deployment

The app runs on [Vercel](https://vercel.com). Every change to `main` deploys automatically. WebSockets require Fluid compute, which is on by default in new projects.
