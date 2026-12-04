import { OrganizerWorkspace } from '@/components/organizer-workspace';

export const metadata = { title: 'Кабинет организатора', robots: { index: false, follow: false } };

export default function Page() {
  return <OrganizerWorkspace />;
}
