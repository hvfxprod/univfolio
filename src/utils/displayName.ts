import type { UserProfile } from '../types';

/** Member label shown across the app: "15학번 홍길동", or just the name when no year is recorded. */
export function displayName(user: Pick<UserProfile, 'realName'> & { matriculationYear?: string }) {
  return [user.matriculationYear?.trim(), user.realName].filter(Boolean).join(' ');
}
