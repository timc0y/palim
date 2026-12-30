export const bookScopes = ['books:read', 'books:write', 'books:send'] as const;
export type BookScope = (typeof bookScopes)[number];

const permissionLabels = new Map([
  ['offline_access', 'Stay connected while you’re away'],
  ['books:read', 'Read your books and files, and see what’s been sent'],
  ['books:write', 'Make books and add images'],
  ['books:send', 'See your Kindles by nickname and send to them'],
]);

export function permissionLabel(scope: string): string {
  return permissionLabels.get(scope) ?? scope;
}
