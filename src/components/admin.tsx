'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@mui/material';
import type { User } from '@/types/api';
import { ROLE_LABELS } from '@/lib/roles';
import { SessionGate } from './account';
import { ApplicationWorkspace } from './application-workspace';
import { CommunityAdmin } from './community-admin';
import { ProgramAdmin } from './program-admin';
import { OrganizerAssignments } from './organizer-assignments';
import { Arrow } from './site-shell';
import './forms.css';
import './community-admin.css';

const sections = {
  overview: 'Главная',
  applications: 'Заявки',
  program: 'Программа',
  organizers: 'Организаторы',
  users: 'Пользователи',
  reports: 'Жалобы',
  content: 'Контент',
  audit: 'Журнал действий',
} as const;
type Section = keyof typeof sections;

function AdminWorkspace({ user }: { user: User }) {
  const isAdmin = user.role === 'admin';
  const [section, setSection] = useState<Section>(isAdmin ? 'overview' : 'applications');
  const [navigationOpen, setNavigationOpen] = useState(false);
  const panel = <>
    <section hidden={section !== 'applications'} aria-labelledby={isAdmin ? 'community-section-applications' : undefined}>
      <ApplicationWorkspace userId={user.id} />
    </section>
    {isAdmin && section !== 'applications' &&
      <section aria-labelledby={`community-section-${section}`}>
        {section === 'program' ? <ProgramAdmin /> : section === 'organizers' ? <OrganizerAssignments />
          : <CommunityAdmin key={section} section={section} user={user} />}
      </section>}
  </>;

  return <>
    <div className="page-heading">
      <p className="eyebrow">RUNWAY / КОМАНДА АГЕНТСТВА</p>
      <h1>{isAdmin ? 'Управление платформой.' : 'Модерация заявок.'}</h1>
      <p>{isAdmin ? 'Программа, заявки, аккаунты и модерация сообщества.' : 'Проверяйте анкеты и фотографии, сохраняйте решения и отвечайте участникам.'}</p>
    </div>
    <div className="account-toolbar">
      <span className="tag">{ROLE_LABELS[user.role]}</span>
      <Link className="text-link" href="/account">Мой кабинет <Arrow /></Link>
    </div>
    {isAdmin ? <div className="community-admin-layout">
      <aside className="community-admin-sidebar" data-open={navigationOpen}>
        <Button className="community-admin-toggle" size="small" type="button" variant="outlined"
          onClick={() => setNavigationOpen(value => !value)} aria-expanded={navigationOpen} aria-controls="community-admin-navigation">
          <span aria-hidden="true">☰</span> Разделы
        </Button>
        <nav id="community-admin-navigation" aria-label="Разделы управления">
          {(Object.keys(sections) as Section[]).map(value => (
            <Button key={value} id={`community-section-${value}`} aria-current={section === value ? 'true' : undefined}
              onClick={() => { setSection(value); setNavigationOpen(false); }}
              variant={section === value ? 'contained' : 'text'}>{sections[value]}</Button>
          ))}
        </nav>
      </aside>
      <div className="community-admin-main">{panel}</div>
    </div> : panel}
  </>;
}

export function Admin() {
  return <main id="main-content" className="page-shell account-section">
    <SessionGate admin>{user => <AdminWorkspace key={`${user.id}:${user.role}`} user={user} />}</SessionGate>
  </main>;
}
