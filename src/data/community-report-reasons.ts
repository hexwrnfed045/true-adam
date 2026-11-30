export const eventReportDescriptionLimit = 2000;

export const feedReportReasons = [
  { value: "spam", label: "Спам" },
  { value: "abuse", label: "Оскорбления или травля" },
  { value: "inappropriate", label: "Неприемлемый контент" },
  { value: "other", label: "Другое" },
] as const;

export const eventReportReasons = [
  { value: "wrong_information", label: "Неверная информация" },
  { value: "fraud", label: "Подозрение на мошенничество" },
  { value: "unsafe_conditions", label: "Небезопасные условия" },
  { value: "inappropriate_conduct", label: "Неприемлемое поведение" },
  { value: "other", label: "Другое" },
] as const;
