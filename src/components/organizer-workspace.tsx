'use client';

import Link from 'next/link';
import { SessionGate } from './account';
import { ApplicationWorkspace } from './application-workspace';

export function OrganizerWorkspace() {
  return <main id="main-content" className="page-shell account-section">
    <SessionGate next="/account/organizer">{user => user.role === 'organizer' ? <>
      <div className="page-heading">
        <Link className="text-link" href="/account">← Мой кабинет</Link>
        <h1>Кабинет организатора</h1>
        <p>Заявки моделей и записи зрителей на ваши мероприятия.</p>
      </div>
      <ApplicationWorkspace key={user.id} userId={user.id} organizer />
    </> : <div className="gated-page">
      <h1>Кабинет организатора</h1>
      <p>Этот раздел доступен аккаунтам с ролью организатора.</p>
      <Link className="button button-dark" href="/account">Мой кабинет</Link>
    </div>}</SessionGate>
  </main>;
}
