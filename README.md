# URL Tint (Firefox Extension)

A Firefox extension that changes the URL bar color based on the current server URL.

The extension uses a configuration map of `server URL -> color` and applies the matching color to
the URL text field so environments are easy to recognize at a glance (for example: local, staging,
production).

## Goals

- Reduce mistakes when switching between environments.
- Make important environments visually distinct.
- Keep configuration simple and explicit.

## How it works

1. Read the current page URL.
2. Extract the server/host.
3. Check a configured map of server URLs to colors.
4. Apply the mapped color to the URL text field.
5. If no match exists, use a default color.

## Configuration

Use a map where the key is a server URL (or host) and the value is a CSS color.

Example:

```json
{
  "localhost": "#2e7d32",
  "staging.example.com": "#ef6c00",
  "app.example.com": "#c62828"
}
```

### Suggested matching rules

- Prefer exact host matches first.
- Optionally support subdomain or prefix matching.
- If multiple rules match, use the most specific one.
- If no rule matches, use a safe default color.

## Project structure

```text
.
├── src/
│   ├── manifest.json
│   ├── background.js
│   ├── content-script.js
│   ├── options.html
│   ├── options.js
│   └── icons/
├── dist/
├── package.json
└── README.md
```

## Packaging

Install dependencies and create a Firefox extension package in `dist/`:

```bash
npm install
npm run build
```

This creates an `.xpi` artifact in `dist/` (for example: `dist/url_tint-0.1.0.xpi`).

Useful commands:

- `npm run lint` validates the extension manifest and files.
- `npm run run` launches Firefox with this extension for local testing.
- `npm run build:zip` creates a `.zip` package instead of `.xpi`.

## Development notes

- Target: Firefox WebExtension APIs.
- Keep color choices accessible (sufficient contrast).
- Validate configured colors before applying.
- Avoid modifying unrelated browser UI.

## Next steps

- Add automated tests for host matching and options sanitization logic.
- Add release automation for signed artifacts.
- Add fallback and conflict-resolution logic.
