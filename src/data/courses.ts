import { getToday } from "./events.ts";

export interface Course {
  id: string;
  title: string;
  duration: string;
  price: string;
  date: string;
  image: string;
  description: string;
  program: string[];
  teacher: string;
  format: string;
  schedule: string[];
  registrationClosed?: boolean;
}

/** Fictional courses and teachers for the frontend demonstration. */
export const courses: Course[] = [
  { id: "runway-basics", title: "Искусство дефиле", duration: "4 недели · 8 занятий", price: "45 000 ₸", date: "2026-11-09", image: "/images/academy-01.jpg", description: "Ваше присутствие начинается с первого шага. Научитесь чувствовать подиум, управлять движением и уверенно держать внимание зала.", program: ["Осанка, баланс и постановка шага", "Повороты, остановки и работа с ритмом", "Дефиле в разных образах и обуви", "Финальный мини-показ и обратная связь"], teacher: "Алина Ким", format: "Очно · Алматы · группа до 8 человек", schedule: ["Понедельник, 19:00–20:30", "Четверг, 19:00–20:30", "Старт: 9 ноября 2026"] },
  { id: "posing", title: "Язык тела", duration: "3 недели · 6 занятий", price: "38 000 ₸", date: "2026-11-14", image: "/images/editorial-01.jpg", description: "Позирование как способ рассказать историю. Развивайте пластику, находите свои ракурсы и создавайте выразительные кадры без скованности.", program: ["Линии тела, силуэт и композиция", "Положение рук и взаимодействие с одеждой", "Эмоция, взгляд и смена поз", "Практическая съёмка с разбором кадров"], teacher: "Марк Сулейменов", format: "Очно · Алматы · группа до 6 человек", schedule: ["Суббота, 12:00–14:00", "Воскресенье, 12:00–14:00", "Старт: 14 ноября 2026"] },
  { id: "camera-confidence", title: "Наедине с камерой", duration: "2 недели · 4 занятия", price: "32 000 ₸", date: "2026-11-21", image: "/images/model-02.jpg", description: "От первого теста до съёмочной площадки. Поймите язык камеры, научитесь работать со светом и соберите собственную визуальную историю.", program: ["Типы съёмок и подготовка к площадке", "Взаимодействие с фотографом", "Работа с естественным и студийным светом", "Тестовая съёмка для портфолио"], teacher: "Диана Омарова", format: "Очно · Астана · группа до 6 человек", schedule: ["Суббота, 15:00–17:00", "Воскресенье, 15:00–17:00", "Старт: 21 ноября 2026"] },
];

/** Registration closes when a group's first teaching day has passed. */
export function isCourseAvailable(course: Course, today = getToday()) {
  return !course.registrationClosed && course.date >= today;
}
