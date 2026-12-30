const CONNECTORS = new Set(["de", "del", "la", "las", "los", "y"]);

/** "María de la Cruz" -> "MC". Para el circulito que acompaña a cada persona. */
export function initials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => /\p{L}/u.test(word));
  const main = words.filter((word) => !CONNECTORS.has(word.toLowerCase()));
  const chosen = (main.length > 0 ? main : words).slice(0, 2);
  return chosen.map((word) => word.match(/\p{L}/u)![0].toUpperCase()).join("") || "?";
}

/** El nombre de pila, para saludar. */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}
