import { isProgramEventId, programEventIds } from "../data/program-event-ids.mjs";
import { findOrganizerForAssignment } from "./account-store.mjs";
import { assignOrganizerEvent } from "./application-store.mjs";

const args = process.argv.slice(2);
const [email, eventId] = args;

if (args.length === 1 && email === "--list") {
  console.log(Object.values(programEventIds).join("\n"));
} else if (args.length !== 2 || !email.trim() || !isProgramEventId(eventId)) {
  console.error("Использование: node src/server/assign-organizer.mjs <email> <id события>");
  console.error("Список событий: node src/server/assign-organizer.mjs --list");
  process.exitCode = 1;
} else {
  try {
    const organizerId = findOrganizerForAssignment(email.trim());
    if (!organizerId) {
      console.error("Аккаунт с ролью организатора не найден.");
      process.exitCode = 1;
    } else if (!assignOrganizerEvent(organizerId, eventId)) {
      console.error("У мероприятия уже есть другой организатор.");
      process.exitCode = 1;
    } else {
      console.log("Мероприятие доступно организатору в разделе «Мои мероприятия».");
    }
  } catch {
    console.error("Не удалось назначить организатора.");
    process.exitCode = 1;
  }
}
