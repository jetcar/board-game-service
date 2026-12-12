# Контракт SDK

Это поверхность, против которой пишет игру автор (человек или ИИ). Источник истины —
файлы `src/sdk/types.ts`, `src/sdk/scene.ts`, `src/sdk/runtime.ts`.

## Игра

Игра — модуль, экспортирующий `export const game: Game<S>`:

| Поле | Тип | Описание |
|---|---|---|
| `id` | `string` | уникальный id |
| `title` | `string` | название |
| `description?` | `string` | описание одной строкой (для каталога) |
| `icon?` | `string` | эмодзи-иконка (для каталога) |
| `assets?` | `Record<string, string>` | словарь PNG data URL, встроенных в bundle |
| `minPlayers` | `number` | мин. игроков |
| `maxPlayers` | `number` | макс. игроков |
| `setup()` | `() => S` | вернуть начальное состояние |
| `onAction(ctx, action)` | `void` | обработать действие, мутировать `ctx.state` |
| `onJoin?(ctx, player)` | `void` | игрок подключился |
| `onLeave?(ctx, playerId)` | `void` | игрок отключился |
| `tick?(ctx, dtMs)` | `void` | ход времени |
| `render(ctx)` | `RenderResult` | публичная + приватные сцены |

## `ctx`

Единственная поверхность, которую видит игра:

- `state` — авторитетное состояние (мутировать напрямую);
- `players`, `playerIds`, `playerCount`;
- `rng()` — детерминированный случайный в `[0,1)`;
- `setTimer(fn, ms) => id`, `clearTimer(id)`;
- `sendTo(playerId, payload)`, `broadcast(payload)`;
- `log(...)`.

## Сцена (`SceneNode`)

Реализованные узлы на момент фазы 0:

- `column { children?, gap?, align? }`
- `row { children?, gap?, align? }`
- `stack { children?, action?, payload? }` — layers children from back to front, centered in the same cell; optional `action`/`payload` makes the cell tappable.
- `zoom-view { child, height?, minScale?, maxScale?, key? }` — interactive pan-and-zoom viewport (pinch/drag + `+`/`−`/`⟲` controls) for large game boards on phone screens. См. ADR-0014.
- `card-deck { children?, key? }` — вертикальная стопка: широкие полосы с названиями следующих карт и одна открытая. Перетягивание вверх/вниз или кнопки листают локально; длинная карта сначала прокручивается, продолжение за краем открывает соседнюю. Нажатие на название открывает соответствующую карту. `key` сохраняет позицию между снимками, изменение ключа начинает с первой карты. Пустая колода скрыта. См. ADR-0012.
- `meeple { color }` — draws a colored player figure for tile overlays.
- `train { cars }` — Android TV side-view train. Each car includes colored figures and counted loot tokens by floor; used for detailed board illustrations while keeping game logic platform-independent.
- `settlers-board { asset, hexes, buildings, roads, ports?, robber?, targets?, width?, height? }` — гексагональное поле острова: сплошной морской планшет с портами `2:1`/`3:1` и корабликами, плотные шестиугольники из атласа местности, жетоны чисел, разбойник на гексе, цветные дороги на гранях, поселения/города на углах и необязательные кликабельные `targets` для выбора места строительства или перестановки разбойника на телефоне. См. ADR-0015.
- `bandit-status { name, color, ammo, purses, jewels, strongboxes }` — compact player panel on TV and phone: colored figure, six cartridge slots, and collected loot counts. No hidden loot values. See ADR-0011.
- `text { text, size? "s"|"m"|"l"|"xl", color?, weight? "normal"|"bold" }`
- `button { label, action, payload?, disabled?, variant? "primary"|"danger"|"ghost" }`
- `input { action, inputType? "text"|"number", placeholder?, value?, submitLabel? }`
- `spacer { size? }`
- `divider`
- `image { asset, width, height, rotation?, crop?, fit?, action?, payload? }` — показывает встроенный ассет; crop задаётся нормированным прямоугольником 0–1. `fit: "contain"` (по умолчанию) сохраняет пропорции изображения внутри заданного прямоугольника; `fit: "fill"` растягивает по обеим осям до `width × height`, например для фона карточки. Необязательные `action`/`payload` делают изображение/тайл нажимаемым. См. ADR-0010, ADR-0014.

`align` у `column` задаёт горизонтальное выравнивание дочерних узлов; у `row` значение
`center` центрирует группу по горизонтали и выравнивает её детей по вертикали.
`stack` places board pieces over tile images without changing the grid cell size.
`train` is a serialized, data-only board primitive. Its TV renderer draws the locomotive, wagons, bandits, Marshal and loot; it cannot execute game code or perform I/O.

Кнопка порождает действие: тап шлёт `{ type: button.action, payload: button.payload }`.
Android сохраняет JSON-тип `payload`: объект, массив, число, boolean или строку
(включая пустую). Объекты не преобразуются в строки при отправке команды.

В Android первый `image` с `fit: fill` внутри `stack` с содержимым используется как растягиваемый фон панели. Высота изображения задаёт минимум: длинный текст увеличивает панель, а ширина ограничивается родительским контейнером.
Поле ввода порождает действие по кнопке «Отправить» или клавише Enter/Done; введённая
строка отправляется как `payload`.

## `RenderResult`

```ts
{
  public: SceneNode;                              // всем (ТВ)
  lobby?: boolean;                               // true: QR виден до начала партии
  players?: Partial<Record<PlayerId, SceneNode>>; // только телефону pid
}
```

`public` показывается всем. `players[pid]` отправляется только телефону `pid`.

## Рантайм (`GameRuntime`)

`new GameRuntime(game, { seed?, onEvent? })`. Методы: `addPlayer(name?)`,
`removePlayer(id)`, `dispatch(action)`, `tick(dtMs)`, `snapshot()`, `getState()`,
`listPlayers()`, `getPlayer(id)`.

PNG-файлы импортируются из папки игры и сборщик встраивает их как data URL в bundle.
ТВ отрисовывает `image`, а при подключении передаёт словарь ассетов телефонам.
