export const RESOURCES = ['wood', 'brick', 'wheat', 'plutonium', 'weapons'] as const;
export type Resource = typeof RESOURCES[number];
export const RESOURCE_LABELS: Record<Resource, string> = { wood: 'Дерево', brick: 'Кирпич', wheat: 'Пшеница', plutonium: 'Плутоний', weapons: 'Оружие' };
export const SPECIES = [
  { id: 'cows', name: 'Коровы', icon: '🐄', color: '#51b7c2' },
  { id: 'pigs', name: 'Свиньи', icon: '🐖', color: '#ed8887' },
  { id: 'sheep', name: 'Овцы', icon: '🐑', color: '#d7c9a4' },
  { id: 'chickens', name: 'Куры', icon: '🐓', color: '#e4b34e' },
] as const;
export const MUTATIONS: Record<string, { name: string; text: string }> = {
  adorable: { name: 'Милашки', text: 'Люди мирно остаются в ваших регионах и помогают защищаться. Их нельзя перемещать.' },
  blueBlooded: { name: 'Голубая кровь', text: 'Начните с арсеналом и тремя стадами вместо амбара и двух стад.' },
  deranged: { name: 'Безумные', text: 'Все ресурсы универсальны. Любая покупка стоит на один ресурс больше обычного.' },
  flying: { name: 'Крылатые', text: 'После подготовки бесплатно перераспределите стада между своими регионами.' },
  intelligent: { name: 'Гении', text: 'Любая покупка за четыре одинаковых ресурса; обмен с запасом 2:1. Можно платить обычную стоимость.' },
  insecure: { name: 'Тревожные', text: 'Начните с плутонием. При дубле ресурсов обязательно нанесите бесплатный ядерный удар.' },
  lucky: { name: 'Везунчики', text: 'Выбирайте оба результата производства. Чужой «?» приносит случайный ресурс; «??» — два одинаковых.' },
  radioactive: { name: 'Радиоактивные', text: 'Ваши стада не получают ядерного урона. Взлом можно заменить новой картой шпиона.' },
  regenerative: { name: 'Регенерация', text: 'Один раз за бой исцелите все свои стада. Полевой госпиталь можно заменить новой картой.' },
  parasitic: { name: 'Паразиты', text: 'Получайте ресурсы также с чужих регионов, соседних с вашими.' },
  zombie: { name: 'Зомби', text: 'Вместо гибели в бою стадо может отступить с одним здоровьем по обычным правилам отступления.' },
};
export const SPIES: Record<string, { name: string; text: string; count: number; vp?: boolean }> = {
  blackmail: { name: 'Шантаж', text: 'Посмотрите ресурсы соперника с большим открытым счётом и заберите до трёх на выбор.', count: 2 },
  doubleAgent: { name: 'Двойной агент', text: 'Украдите по два случайных ресурса у каждого соперника с большим открытым счётом.', count: 2 },
  hospital: { name: 'Полевой госпиталь', text: 'Исцелите все свои стада, кроме находящихся в регионах, облучённых в этот ход.', count: 3 },
  hacking: { name: 'Взлом', text: 'Отмените урон одного ядерного удара по вам. Сыграйте в ответ на удар.', count: 3 },
  pocket: { name: 'Карманная бомба', text: 'Нанесите два урона соседнему региону. Защитник распределяет урон. Возможен ответный удар.', count: 4 },
  propaganda: { name: 'Пропаганда', text: 'Выберите ресурс. Каждый соперник, имеющий его, отдаёт вам одну карту.', count: 3 },
  thievery: { name: 'Кража', text: 'Возьмите из запаса три одинаковых ресурса на выбор.', count: 3 },
  capitalism: { name: 'Капитализм', text: 'Одно тайное победное очко.', count: 1, vp: true },
  carnivorous: { name: 'Хищники', text: 'Одно тайное победное очко.', count: 1, vp: true },
  domestication: { name: 'Одомашнивание', text: 'Одно тайное победное очко.', count: 1, vp: true },
  plumbing: { name: 'Водопровод', text: 'Одно тайное победное очко.', count: 1, vp: true },
};
export const COSTS: Record<string, Partial<Record<Resource, number>>> = {
  barn: { wood: 1, brick: 1, wheat: 1, plutonium: 1 }, armory: { weapons: 3, plutonium: 2 }, spy: { wood: 1, wheat: 1 }, nuke: { weapons: 1, plutonium: 1, brick: 1 },
};
