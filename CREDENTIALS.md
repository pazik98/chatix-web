# Chatix Web — данные для входа и тестов

## Аккаунт (официальный бэкенд api.stoat.chat)

| Поле      | Значение                |
| --------- | ----------------------- |
| Email     | `nefyodovd98@mail.ru`   |
| Пароль    | `chatix-vibe-2026`      |
| Юзернейм  | `pazik98`               |
| Статус    | email подтверждён, вход выполнен |

- Аккаунт создан через форму `/login/create` на официальном бэкенде; hCaptcha пройдена вручную.
- Старый черновик `pazik98@chatix.dev` / `chatix-vibe-2026`: у домена chatix.dev нет MX-записей,
  письмо подтверждения не доставляется — аккаунт не активирован, можно удалить.

## Запуск клиента

```bash
cd for-web
mise install   # node 26 / pnpm 11 / deno по .mise/config.toml
mise dev       # http://localhost:5173 (vite --host)
```

- `.env`: `VITE_API_URL` закомментирован → клиент ходит на официальный **api.stoat.chat**.
- Ассеты: `packages/client/assets` — сабмодуль (интранет git.stoatinternal.com);
  rebrand-слой `packages/client/scripts/assets_rebrand/` накатывается поверх в `copyAssets.mjs`.
- i18n-каталоги: после правок `messages.po` — `mise run lingui:compile`.

## Тесты

- Юнит: `pnpm --filter client test:unit` (vitest).
- E2E: playwright-таски mise (`test:e2e`, зависимости — `test:e2e:install-deps`).
- Проверено вручную 2027-01-01 (ветка `feat/rebrand-chatix`):
  - регистрация/вход с hCaptcha;
  - домашняя страница: «Пожертвовать Chatix», «Оставить отзыв о Chatix»;
  - настройки: секция «CHATIX», профиль `pazik98`, «Внешний вид» — без «Stoat»;
  - заголовок вкладки «Chatix».

## Заметки по hCaptcha на localhost

- Sitekey `3daae85e-09ab-4ff6-9f24-e8f4f335e433`, `size="invisible"`; варнинг «localhost detected» — ожидаемый.
- Первый `execute()` часто отдаёт «Please try again» без картинки: помогает закрыть модалку челленджа
  и ресабмитить; новый челлендж рисуется на canvas (тип hsw).
