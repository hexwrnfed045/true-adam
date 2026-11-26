export const selectableAccountRoles = [
  { id: "student", label: "Ученик", status: "active" },
  { id: "model", label: "Модель / кандидат в модели", status: "pending" },
  { id: "organizer", label: "Организатор", status: "pending" },
  { id: "brand", label: "Представитель бренда / дизайнер", status: "pending" },
  { id: "booker", label: "Представитель модельного агентства / букер", status: "pending" },
  { id: "photographer", label: "Фотограф / видеограф", status: "pending" },
  { id: "stylist", label: "Стилист / визажист / парикмахер", status: "pending" },
  { id: "teacher", label: "Преподаватель / тренер", status: "pending" },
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
