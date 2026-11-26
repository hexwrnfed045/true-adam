import "server-only";
import { readPortfolioDefaults } from "./account-store.mjs";

export function getPortfolioDefaults(account: { id: string; bio: string }, photos: readonly { id: string }[]) {
  const stored = readPortfolioDefaults(account.id);
  const photoIds = photos.map(photo => photo.id);
  return {
    bio: stored?.bio ?? account.bio,
    photoIds: stored ? photoIds.filter(id => stored.photoIds.includes(id)) : photoIds,
  };
}
