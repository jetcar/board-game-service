# Board Game Service

Платформа общих настольных игр: телевизор запускает локальную партию и соединяет
телефоны, центральный сервер предоставляет каталог, файлы игр и инструменты публикации.
Центральный сервер сам в игры не играет.

## Запуск каталога

```bash
npm install
npm start
```

Каталог открывается на `http://localhost:8080`. API телевизора: `/api/games`. Ключ
администратора печатается в консоль сервера; для постоянного ключа установите
`ADMIN_TOKEN`. Публикации сохраняются в `game-catalog-data/` или `GAME_CATALOG_DIR`.

## Создание и публикация игры

Игры используют контракт в [`docs/03-sdk-contract.md`](docs/03-sdk-contract.md). Создайте
игру из шаблона `npm run new-game -- <id> <title>`, соберите bundle командой
`npm run bundle-games`, затем зарегистрируйте игру и загрузите `bundle.js` через форму
каталога. API также принимает дополнительные файлы игры.

## Проверка

```bash
npm run typecheck
npm run smoke
npm run catalog-smoke
```

Подробности API, публикации и Android загрузки: [`docs/05-game-distribution.md`](docs/05-game-distribution.md).
