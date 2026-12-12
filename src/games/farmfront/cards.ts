export const RESOURCES = ['wood', 'brick', 'wheat', 'plutonium', 'weapons'] as const;
export type Resource = typeof RESOURCES[number];
export const RESOURCE_LABELS: Record<Resource, string> = { wood: 'Дерево', brick: 'Кирпич', wheat: 'Пшеница', plutonium: 'Плутоний', weapons: 'Оружие' };
export const RESOURCE_LABELS_EN: Record<Resource, string> = { wood: 'Wood', brick: 'Brick', wheat: 'Wheat', plutonium: 'Plutonium', weapons: 'Weapons' };
export const SPECIES = [
  { id: 'cows', name: 'Коровы', en: 'Cows', icon: '🐄', color: '#51b7c2' },
  { id: 'pigs', name: 'Свиньи', en: 'Pigs', icon: '🐖', color: '#ed8887' },
  { id: 'sheep', name: 'Овцы', en: 'Sheep', icon: '🐑', color: '#d7c9a4' },
  { id: 'chickens', name: 'Куры', en: 'Chickens', icon: '🐓', color: '#e4b34e' },
] as const;
export const MUTATIONS: Record<string, { name: string; text: string; enName: string; enText: string }> = {
  adorable: { name: 'Милашки', text: 'Люди мирно остаются в ваших регионах и помогают защищаться. Их нельзя перемещать.', enName: 'Adorable', enText: 'Humans peacefully stay in your regions and help defend them. They cannot be moved.' },
  blueBlooded: { name: 'Голубая кровь', text: 'Начните с арсеналом и тремя стадами вместо амбара и двух стад.', enName: 'Blue-Blooded', enText: 'Start with an armory and three herds instead of a barn and two herds.' },
  deranged: { name: 'Безумные', text: 'Все ресурсы универсальны. Любая покупка стоит на один ресурс больше обычного.', enName: 'Deranged', enText: 'All resources are wild. Every purchase costs one more resource than usual.' },
  flying: { name: 'Крылатые', text: 'После подготовки бесплатно перераспределите стада между своими регионами.', enName: 'Flying', enText: 'After preparation, freely redistribute herds among your regions.' },
  intelligent: { name: 'Гении', text: 'Любая покупка за четыре одинаковых ресурса; обмен с запасом 2:1. Можно платить обычную стоимость.', enName: 'Intelligent', enText: 'Buy anything with four matching resources; bank trade 2:1. Normal costs still allowed.' },
  insecure: { name: 'Тревожные', text: 'Начните с плутонием. При дубле ресурсов обязательно нанесите бесплатный ядерный удар.', enName: 'Insecure', enText: 'Start with plutonium. On resource doubles, you must launch a free nuclear strike.' },
  lucky: { name: 'Везунчики', text: 'Выбирайте оба результата производства. Чужой «?» приносит случайный ресурс; «??» — два одинаковых.', enName: 'Lucky', enText: 'Choose both production dice. Each opponent "?" gives a random resource; "??" gives two matching.' },
  radioactive: { name: 'Радиоактивные', text: 'Ваши стада не получают ядерного урона. Взлом можно заменить новой картой шпиона.', enName: 'Radioactive', enText: 'Your herds take no nuclear damage. Hacking may be replaced with a new spy card.' },
  regenerative: { name: 'Регенерация', text: 'Один раз за бой исцелите все свои стада. Полевой госпиталь можно заменить новой картой.', enName: 'Regenerative', enText: 'Once per battle, heal all your herds. Field Hospital may be replaced with a new spy card.' },
  parasitic: { name: 'Паразиты', text: 'Получайте ресурсы также с чужих регионов, соседних с вашими.', enName: 'Parasitic', enText: 'Also gain resources from opponents’ regions adjacent to yours.' },
  zombie: { name: 'Зомби', text: 'Вместо гибели в бою стадо может отступить с одним здоровьем по обычным правилам отступления.', enName: 'Zombie', enText: 'Instead of dying in battle, a herd may retreat with 1 HP following normal retreat rules.' },
};
export const SPIES: Record<string, { name: string; text: string; enName: string; enText: string; count: number; vp?: boolean }> = {
  blackmail: { name: 'Шантаж', text: 'Посмотрите ресурсы соперника с большим открытым счётом и заберите до трёх на выбор.', enName: 'Blackmail', enText: 'Inspect an opponent with more public VP and take up to three resources of your choice.', count: 2 },
  doubleAgent: { name: 'Двойной агент', text: 'Украдите по два случайных ресурса у каждого соперника с большим открытым счётом.', enName: 'Double Agent', enText: 'Steal two random resources from each opponent with more public VP.', count: 2 },
  hospital: { name: 'Полевой госпиталь', text: 'Исцелите все свои стада, кроме находящихся в регионах, облучённых в этот ход.', enName: 'Field Hospital', enText: 'Heal all your herds except those in regions nuked this turn.', count: 3 },
  hacking: { name: 'Взлом', text: 'Отмените урон одного ядерного удара по вам. Сыграйте в ответ на удар.', enName: 'Hacking', enText: 'Cancel the damage of one nuclear strike against you. Play in response to a strike.', count: 3 },
  pocket: { name: 'Карманная бомба', text: 'Нанесите два урона соседнему региону. Защитник распределяет урон. Возможен ответный удар.', enName: 'Pocket Nuke', enText: 'Deal two damage to an adjacent region. Defender assigns damage. Retaliation is possible.', count: 4 },
  propaganda: { name: 'Пропаганда', text: 'Выберите ресурс. Каждый соперник, имеющий его, отдаёт вам одну карту.', enName: 'Propaganda', enText: 'Choose a resource. Every opponent who has it gives you one card.', count: 3 },
  thievery: { name: 'Кража', text: 'Возьмите из запаса три одинаковых ресурса на выбор.', enName: 'Thievery', enText: 'Take three matching resources of your choice from the supply.', count: 3 },
  capitalism: { name: 'Капитализм', text: 'Одно тайное победное очко.', enName: 'Capitalism', enText: 'One secret victory point.', count: 1, vp: true },
  carnivorous: { name: 'Хищники', text: 'Одно тайное победное очко.', enName: 'Carnivorous', enText: 'One secret victory point.', count: 1, vp: true },
  domestication: { name: 'Одомашнивание', text: 'Одно тайное победное очко.', enName: 'Domestication', enText: 'One secret victory point.', count: 1, vp: true },
  plumbing: { name: 'Водопровод', text: 'Одно тайное победное очко.', enName: 'Plumbing', enText: 'One secret victory point.', count: 1, vp: true },
};
export const COSTS: Record<string, Partial<Record<Resource, number>>> = {
  barn: { wood: 1, brick: 1, wheat: 1, plutonium: 1 }, armory: { weapons: 3, plutonium: 2 }, spy: { wood: 1, wheat: 1 }, nuke: { weapons: 1, plutonium: 1, brick: 1 },
};
