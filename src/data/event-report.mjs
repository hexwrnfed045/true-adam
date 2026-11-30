export const eventReportDescriptionLimit = 2000;

/** @type {ReadonlyArray<{value: string, label: string}>} */
export const eventReportReasons = [
  { value: "wrong_information", label: "Неверная информация" },
  { value: "fraud", label: "Подозрение на мошенничество" },
  { value: "unsafe_conditions", label: "Небезопасные условия" },
  { value: "inappropriate_conduct", label: "Неприемлемое поведение" },
  { value: "other", label: "Другое" },
];
