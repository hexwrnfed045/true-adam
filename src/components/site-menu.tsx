import Link from "next/link";
import { MenuPopup } from "./menu-popup";
import "./site-menu.css";

export function SiteMenu() {
  return (
    <header className="runway-menu-header">
      <Link href="/" className="runway-wordmark" aria-label="Runway Models, главная">
        RM.
      </Link>
      <MenuPopup />
    </header>
  );
}
