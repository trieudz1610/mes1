# Operations

## Runtime config

- Copy `config.example.json` to `config.local.json` for local secrets and runtime settings.
- Keep `.env` or `.env.local` for simple overrides such as `PORT`, `BOT_PREFIX`, `WOLFRAM_APP_ID`, and API keys.
- `config.local.json` is the writable runtime file. Commands that update config should write there instead of the tracked template.
- For multi-account, each profile uses its own `profiles/<name>/config.local.json`. See `docs/MULTI_ACCOUNT.md`.

## Process manager

- PM2:
  - `pm2 start ecosystem.config.js`
  - `pm2 logs tatsuytb-bot`
  - `pm2 restart tatsuytb-bot`
  - `pm2 save`
- Windows service:
  - Use NSSM to wrap `node index.js` in the repo root if you want the bot to start with Windows.
  - Point stdout/stderr logs to `logs/` and keep the working directory at the repo root.

## Verification

- Run `npm run smoke` after changing boot, config, or media routing.
- Use `node -c main.js` for a quick syntax check before restart.
- If secrets were already committed in the past, rotate them and then untrack the files with `git rm --cached`.
