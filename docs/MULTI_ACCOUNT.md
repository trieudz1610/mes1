# Multi Account

## Tong quan

- Moi account chay duoi 1 `profile` rieng.
- Profile `default` dung file o root du an nhu hien tai.
- Cac profile khac nam trong `profiles/<ten-profile>/`.

## Moi profile se co rieng

- `config.local.json`
- `appstate.json`
- `data.sqlite`
- `logs/`
- `runtime/`

## Tao profile moi

```powershell
node scripts/create-profile.js --name acc2
```

Neu muon them profile vao danh sach supervisor ngay:

```powershell
node scripts/create-profile.js --name acc2 --enable
```

## Chay 1 account rieng

```powershell
$env:BOT_PROFILE="acc2"
node index.js
```

## Chay nhieu account cung luc

1. Copy `profiles/accounts.example.json` thanh `profiles/accounts.json`
2. Bat `enabled: true` cho cac profile muon chay
3. Tao tung profile bang `node scripts/create-profile.js --name accX`
4. Nap appstate dung vao `profiles/<ten-profile>/appstate.json`
5. Chay `node index.js`

## Healthcheck

- Tong quan supervisor: `GET /healthz`
- Theo tung acc: `GET /healthz/<ten-profile>`

Vi du:

- `/healthz/default`
- `/healthz/acc2`
