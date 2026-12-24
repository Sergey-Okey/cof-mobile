// Дизайн-правила отступов для форм, карточек и списков.
//
// База — 8dp-сетка: все отступы кратны 4 или 8 (4/8/16/24/32).
//   Material 2 «Spacing methods»: m2.material.io/design/layout/spacing-methods.html
//   Atlassian «Spacing»: atlassian.design/fundamentals/spacing
//
// Проблема, которую решает файл: раньше все зазоры были одинаковыми, и не было
// видно, к чему относится элемент — к своему полю, к группе полей или к новой
// секции. Ниже зазоры различены по смыслу:
//   label → своё поле        6   (одна смысловая пара)
//   поле  → поле той группы 16   (одна логическая группа)
//   группа → группа          24   (несвязанные блоки / новое действие)
//   секция → контент         32 сверху / 12 снизу (заголовки)
//
// Спецификации, на которые ссылаются комментарии:
//   m3.material.io/components/text-fields/specs
//   m3.material.io/components/cards/specs
//   m3.material.io/components/lists/specs
//   developer.apple.com/design/human-interface-guidelines/ (target sizes)
//
// НЕ импортируйте сюда constants/theme.ts — файл самодостаточен и не должен
// создавать зависимостей.

// Формы: вход, регистрация, настройки.
export const form = {
  // label → своё поле. Правило близости (Atlassian): метка относится к полю,
  // а не к предыдущему блоку. M3 рекомендует 4-8dp; 6 — как в вебе (6px).
  labelGap: 6,

  // поле → поле одной логической группы (email и пароль одной формы входа).
  fieldGap: 16,

  // несвязанные группы: поле → кнопка нового действия, форма → разделитель.
  groupGap: 24,

  // поле → связанное с ним действие («Забыли пароль?» под своим полем,
  // подсказка/ошибка под паролем). Меньше groupGap, т.к. связь есть: 8-12dp.
  fieldActionGap: 12,

  // заголовок НОВОЙ секции сверху: отделяем от предыдущего блока (24-32dp).
  sectionGapTop: 32,

  // заголовок секции → её первый элемент (связанная группа: 8-16dp).
  sectionGapBottom: 12,

  // высота поля ввода: M3 text fields — 56dp, padding по бокам 16dp.
  fieldHeight: 56,

  // высота главной кнопки (CTA): M3 — 56dp.
  buttonHeight: 56,

  // минимальная тапабельная площадь: Apple HIG — 44x44pt,
  // Android (Material) — 48x48dp; зазор между таргетами ≥8dp.
  touchTargetMin: 44,

  // боковые поля экрана: Material 2 responsive layout — 16dp.
  screenPadX: 16,
};

// Карточки: M3 Cards specs — padding 16dp, corner radius 12dp (corner-medium),
// между соседними карточками не больше 8dp.
// Радиус 12 не из theme.radius (там sm=8/md=16/lg=24) — для карточек списков
// используем значение из M3-спеки; theme.ts не меняем.
export const card = {
  padding: 16,
  gap: 8,
  radius: 12,
};

// Списки: M3 lists specs — строка 56dp (1 строка) / 72dp (2 строки),
// слева 16dp, справа 24dp (trailing-иконки ближе к краю), divider отступ 16dp.
export const list = {
  rowMinHeight: 56,
  rowTwoLineHeight: 72,
  padLeft: 16,
  padRight: 24,
  dividerInset: 16,
};
