import type { Application, ApplicationStatus, ApplicationType, User } from '../types/api';
import { calculateAge } from './profile.ts';
import { getToday } from '../data/events.ts';

export function applicationDefaults(user: User, applications: Application[], type: ApplicationType, today?: string, template?: Application | null): Record<string, string> {
  const saved = template?.userId === user.id && template.type === type ? template : null;
  const personal = applications
    .filter(item => item.userId === user.id && item.type !== 'collaboration')
    .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  const history = type === 'collaboration'
    ? applications.filter(item => item.userId === user.id && item.type === type)
      .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
    : personal;
  const model = personal.find(item => item.type === 'model');
  const measurements = (saved && type === 'model' ? saved.measurements : model?.measurements)?.match(/\d+/g) ?? [];
  const age = calculateAge(user.birthDate, today) ?? personal.find(item => item.age != null)?.age;
  return {
    name: saved?.name ?? user.name,
    city: saved?.city ?? user.city,
    phone: saved ? saved.phone : user.phone || history.find(item => item.phone)?.phone || '',
    age: String(saved && (type === 'model' || type === 'course') ? saved.age ?? '' : age ?? ''),
    height: String(saved && type === 'model' ? saved.height ?? '' : user.height ?? model?.height ?? ''),
    chest: String(saved && type === 'model' ? measurements[0] ?? '' : user.chest ?? measurements[0] ?? ''),
    waist: String(saved && type === 'model' ? measurements[1] ?? '' : user.waist ?? measurements[1] ?? ''),
    hips: String(saved && type === 'model' ? measurements[2] ?? '' : user.hips ?? measurements[2] ?? ''),
    description: type === 'model' || type === 'course'
      ? saved ? saved.description : user.experience || personal.find(item => item.type === type)?.description || ''
      : '',
  };
}

export interface ApplicationFilters {
  query: string;
  type: ApplicationType | 'all';
  status: ApplicationStatus | 'all';
  city: string;
  project: string;
  createdFrom: string;
  createdUntil: string;
  sort: 'newest' | 'oldest' | 'name' | 'age-asc' | 'age-desc';
}

export const defaultApplicationFilters: ApplicationFilters = {
  query: '', type: 'all', status: 'all', city: '', project: '', createdFrom: '', createdUntil: '', sort: 'newest',
};

export function filterApplications(applications: Application[], filters: ApplicationFilters) {
  const query = filters.query.trim().toLocaleLowerCase('ru');
  const { createdFrom, createdUntil } = filters;
  if (createdFrom && createdUntil && createdFrom > createdUntil) return [];
  return applications.filter(item =>
    (filters.type === 'all' || item.type === filters.type) &&
    (filters.status === 'all' || item.status === filters.status) &&
    (!filters.city || item.city === filters.city) &&
    (!filters.project || `${item.type}:${item.targetId ?? ''}` === filters.project) &&
    matchesDate(item.createdAt, createdFrom, createdUntil) &&
    `${item.name} ${item.email} ${item.phone} ${item.city} ${item.title} ${item.reference}`.toLocaleLowerCase('ru').includes(query)
  ).sort((a, b) => {
    const newest = b.createdAt.localeCompare(a.createdAt);
    switch (filters.sort) {
      case 'oldest': return -newest;
      case 'name': return a.name.localeCompare(b.name, 'ru') || newest;
      case 'age-asc':
      case 'age-desc':
        // Older course applications may have no age. Keep them at the end in either direction.
        if (a.age == null) return b.age == null ? newest : 1;
        if (b.age == null) return -1;
        return (filters.sort === 'age-asc' ? a.age - b.age : b.age - a.age) || newest;
      default: return newest;
    }
  });
}

function matchesDate(createdAt: string, from: string, until: string) {
  if (!from && !until) return true;
  const created = new Date(createdAt);
  if (Number.isNaN(created.getTime())) return false;
  const day = getToday(created);
  return (!from || day >= from) && (!until || day <= until);
}
