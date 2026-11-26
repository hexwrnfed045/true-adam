import { approveRequestedRole } from "./account-store.mjs";

const [email, roleId] = process.argv.slice(2);
if (process.argv.length !== 4 || !email?.trim() || !roleId) {
  console.error("Использование: node src/server/approve-role.mjs <email> <роль>");
  process.exitCode = 1;
} else {
  try {
    if (approveRequestedRole(email.trim().toLowerCase(), roleId)) {
      console.log("Запрошенная роль подтверждена.");
    } else {
      console.error("Ожидающая подтверждения роль не найдена.");
      process.exitCode = 1;
    }
  } catch {
    console.error("Не удалось подтвердить роль.");
    process.exitCode = 1;
  }
}
