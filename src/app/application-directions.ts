export const applicationDirections = [
  {
    id: "shows",
    targetId: "shows-interest",
    label: "Показы",
    destination: "Интерес к показам",
    description: "Оставьте контакт для связи с командой Runway Models о будущих показах.",
    recipient: "Команда Runway Models",
    kind: "inquiry",
  },
  {
    id: "shoots",
    targetId: "shoots-interest",
    label: "Съёмки",
    destination: "Интерес к съёмкам",
    description: "Оставьте контакт для связи с командой Runway Models о будущих съёмках.",
    recipient: "Команда Runway Models",
    kind: "inquiry",
  },
  {
    id: "castings",
    targetId: "castings-interest",
    label: "Кастинги",
    destination: "Интерес к кастингам",
    description: "Оставьте контакт для связи с командой Runway Models о будущих кастингах.",
    recipient: "Команда Runway Models",
    kind: "inquiry",
  },
  {
    id: "academy",
    targetId: "runway-and-posing-basics",
    label: "Обучение",
    destination: "Основы дефиле и позирования",
    description:
      "Начальный курс для тех, кто хочет освоить подиумную походку, позирование и работу перед камерой.",
    recipient: "Организаторы курса",
    kind: "registration",
  },
] as const;
