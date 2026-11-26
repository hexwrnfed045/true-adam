import type { Metadata } from "next";
import { SiteMenu } from "@/components/site-menu";
import "./globals.css";

export const metadata: Metadata = {
  title: "Runway Models — каталог моделей",
  description:
    "Каталог Runway Models и форма для запросов по выбранной модели.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru">
      <body>
        <div className="runway-page"><SiteMenu /></div>
        {children}
      </body>
    </html>
  );
}
