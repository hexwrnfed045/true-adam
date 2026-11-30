import type { Application } from '../types/api.ts';
import { events, getToday, isEventAvailable, isViewerRegistrationAvailable, type RunwayEvent } from '../data/events.ts';
import { courses, isCourseAvailable, type Course } from '../data/courses.ts';

interface ProgramLookup {
  event: (id: string | null) => RunwayEvent | undefined;
  course: (id: string | null) => Course | undefined;
}

const seedProgram: ProgramLookup = {
  event: id => events.find(item => item.id === id),
  course: id => courses.find(item => item.id === id),
};

export function applicationEditReason(application: Application, today = getToday(), program?: ProgramLookup): string | null {
  if (!program && application.editReason !== undefined) return application.editReason;
  const catalog = program ?? seedProgram;
  if (application.status === 'withdrawn') return 'Отозванную заявку нельзя редактировать. Подайте новую заявку.';
  if (application.type === 'model' && !application.targetId) return null;
  if (application.type === 'collaboration') {
    return application.projectDate >= today ? null : 'Дата проекта уже прошла. Создайте новый запрос на сотрудничество.';
  }
  if (application.type === 'course') {
    const course = catalog.course(application.targetId);
    return course && isCourseAvailable(course, today) ? null : 'Курс уже начался или запись на него закрыта.';
  }
  const event = catalog.event(application.targetId);
  if (!event || !isEventAvailable(event, today)) return 'Приём заявок на это событие закрыт.';
  if (application.type === 'viewer' && !isViewerRegistrationAvailable(event, today)) return 'Зрительская запись на это событие недоступна.';
  return null;
}

export function canEditApplication(application: Application, today = getToday()) {
  return applicationEditReason(application, today) === null;
}
