
Slop timer for stand up, makes a nice ding when it's done.

## Build

```sh
just build
```

This inlines the CSS and JavaScript into the deployable `standup-timer.html` file.

## Run locally

```sh
just serve
```

Open <http://localhost:8000/standup-timer.html>. Click **Start** once to allow browser audio.

## Upload to R2

Authenticate Wrangler with `npx wrangler login`, then provide the bucket name:

```sh
just upload my-bucket
```

The file is uploaded as `standup-timer.html` with the `text/html` content type. For CI, Wrangler also supports the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` environment variables.
