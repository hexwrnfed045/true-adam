export const adminSections = {
  overview: "Главная",
  users: "Пользователи",
  reports: "Жалобы",
  content: "Контент",
  audit: "Журнал действий",
};

export type Section = keyof typeof adminSections;

export function adminSection(section: string | string[] | undefined): Section {
  return typeof section === "string" && Object.hasOwn(adminSections, section)
    ? section as Section
    : "overview";
}
