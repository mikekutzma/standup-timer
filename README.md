
Slop timer for stand up, makes a nice ding when it's done.

## Build

```sh
just build
```

This inlines the CSS and application JavaScript into the deployable `standup-timer.html` file. Trystero 0.25.4 loads at runtime from esm.sh; no Node dependencies or backend are needed to build or host the site.

## Run locally

```sh
just serve
```

Open <http://localhost:8000/standup-timer.html> in two browser windows to try sharing. Click **Enable sound** in each window to allow browser audio without changing the shared timer. Timer controls also enable audio.

## Shared room

- Everyone on the same host (including port) automatically joins one room. Paths, query strings, and fragments do not create separate rooms.
- Start/pause, reset, and duration selection affect everyone connected. Late joiners receive the current timer; colored guest cursors show other participants' viewport-relative pointer positions.
- Countdown updates use an absolute deadline, not a stream of ticks. Device clocks should be synchronized. Concurrent edits resolve by logical revision, then client ID, so peers converge even when messages arrive out of order.
- State lives in browsers only. When everyone leaves, it is lost. Disconnected users can still operate locally; their changes reconcile when peers reconnect.
- This is a public, unauthenticated room: anyone visiting can control the timer. WebRTC peers can learn each other's IP addresses. Do not use this room for sensitive information.
- [Trystero](https://trystero.dev/) uses public Nostr relays for discovery and WebRTC for peer-to-peer data. Serve over HTTPS (or localhost). CDN/relay availability and firewalls can prevent sharing; no TURN relay is configured. The connection indicator counts connected peers, not all visitors guaranteed to be online.

## Test

With Node.js 22+ installed:

```sh
just test
```

Tests cover timer transitions, late-join snapshots, conflict resolution, malformed messages, cursor updates, and cleanup using a mocked transport. To check real connectivity, open two windows, wait for **2 connected**, move both pointers, and exercise start/pause, duration, and reset from either window. Open a third window mid-countdown and confirm it catches up. Real relay/WebRTC connectivity is not covered by the automated tests.

## Upload to R2

Authenticate Wrangler with `npx wrangler login`, then provide the bucket name:

```sh
just upload my-bucket
```

The file is uploaded as `standup-timer.html` with the `text/html` content type. For CI, Wrangler also supports the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` environment variables.
