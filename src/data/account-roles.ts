export const selectableAccountRoles = [
  { id: "student", label: "Ученик" },
  { id: "model", label: "Модель / кандидат в модели" },
  { id: "organizer", label: "Организатор" },
  { id: "brand", label: "Представитель бренда / дизайнер" },
  { id: "booker", label: "Представитель модельного агентства / букер" },
  { id: "photographer", label: "Фотограф / видеограф" },
  { id: "stylist", label: "Стилист / визажист / парикмахер" },
  { id: "teacher", label: "Преподаватель / тренер" },
] as const;

const baseRoles = new Map([
  ["guest", "Гость"],
  ["viewer", "Зритель"],
  ["moderator", "Модератор / контент-менеджер"],
  ["admin", "Администратор"],
]);

export function getRoleLabel(id: string) {
  return baseRoles.get(id) ?? selectableAccountRoles.find((role) => role.id === id)?.label ?? id;
}
