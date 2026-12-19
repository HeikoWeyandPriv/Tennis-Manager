// Example script without game logic: proves that `pnpm tool example` works.
export function greet(name: string): string {
  return `Hallo ${name} – tools/ funktioniert.`;
}

export function main(args: string[]): void {
  console.log(greet(args[0] ?? "Welt"));
}
