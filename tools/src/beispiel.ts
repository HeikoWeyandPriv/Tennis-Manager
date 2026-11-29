// Beispiel-Skript ohne Spiellogik: belegt, dass die Ausführung über `pnpm tool beispiel` funktioniert.
export function gruss(name: string): string {
  return `Hallo ${name} – tools/ funktioniert.`;
}

export function main(args: string[]): void {
  console.log(gruss(args[0] ?? "Welt"));
}
