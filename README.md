# Ant Media SDK v2 — Examples

Ready-to-run HTML examples for [Ant Media WebRTC SDK v2](https://github.com/ant-media/StreamApp). All assets (SDK, adapter, jQuery, Bootstrap, CSS) are already in place — clone, serve, open.

## Run

```bash
git clone <this-repo-url> ams-sdk-v2-examples
cd ams-sdk-v2-examples
python3 -m http.server 8080
```

Then open [http://localhost:8080](http://localhost:8080) and pick an example.

> Any static file server works (`npx serve`, `php -S`, nginx, etc.). HTTPS is only required if you serve from a non-`localhost` origin, since `getUserMedia` needs a secure context.

## Examples

| File | What it shows |
|---|---|
| [`publish-v2.html`](publish-v2.html) | Publish a single stream (camera/mic or screen) to an AMS server |
| [`play-v2.html`](play-v2.html) | Play a stream from an AMS server |
| [`conference-v2.html`](conference-v2.html) | Multi-party conference using a direct WebSocket URL (self-managed AMS) |
| [`conference-v2-auto-managed.html`](conference-v2-auto-managed.html) | Same conference, but against the Auto-Managed Live Streaming Service — pass a Lambda HTTPS URL and the SDK provisions an AMS instance on demand |
| [`data-only-v2.html`](data-only-v2.html) | WebRTC data channel only — no media |

## Pointing an example at your server

### Self-managed AMS

All examples except the auto-managed one accept a `websocketURL` (and other) query params:

```
http://localhost:8080/conference-v2.html?websocketURL=wss://your-server:5443/live/websocket&roomId=room1
```

### Auto-managed service

For `conference-v2-auto-managed.html`, pass your Lambda endpoint URL:

```
http://localhost:8080/conference-v2-auto-managed.html?httpEndpointUrl=https://your-lambda.lambda-url.us-east-1.on.aws/&roomId=room1
```

See [How to Enable Auto-Managed Live Streaming Service](https://antmedia.io/docs/) to get a Lambda URL.

## Folder layout

```
.
├── *.html              # the examples
├── js/
│   ├── index.js        # SDK v2 entry point
│   ├── core/ client/ utils/   # SDK modules
│   ├── external/       # adapter-latest, jquery, notify
│   ├── fetch.stream.js
│   └── utility.js
└── css/
    ├── common.css
    └── external/bootstrap4/
```

Everything is a plain static asset — no build step.

## Updating the SDK

These examples vendor the compiled SDK under `js/`. To refresh against the latest build from [ant-media/StreamApp](https://github.com/ant-media/StreamApp):

```bash
# from a StreamApp checkout
cd packages/webrtc-sdk
npm run build
cp dist/index.js /path/to/this-repo/js/
cp -r dist/core  /path/to/this-repo/js/
cp -r dist/client /path/to/this-repo/js/
cp -r dist/utils /path/to/this-repo/js/
```

## License

Same license as [ant-media/StreamApp](https://github.com/ant-media/StreamApp).
