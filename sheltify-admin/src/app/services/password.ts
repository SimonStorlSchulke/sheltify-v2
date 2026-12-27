/** Same limits as the backend. bcrypt can't hash more than 72 bytes. */
export function validatePassword(password: string): string | undefined {
  if (password.length < 8) return 'Das Passwort muss mindestens 8 Zeichen lang sein.';
  if (new TextEncoder().encode(password).length > 72) return 'Das Passwort darf höchstens 72 Zeichen lang sein.';
  return undefined;
}
