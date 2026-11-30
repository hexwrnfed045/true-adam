import Link from "next/link";
import { eventReportHref } from "./event-query";
import styles from "./event-report-link.module.css";

export function EventReportLink({ id, title }: { id: string; title: string }) {
  return (
    <Link href={eventReportHref(id)} className={styles.link} aria-label={`Пожаловаться на событие «${title}»`}>
      Пожаловаться
    </Link>
  );
}
