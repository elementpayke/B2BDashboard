import styles from "./landing.module.css";

/** Background-image class for a design flag chip (public/design/assets/flags/w40/<iso>.webp). */
export function flag(iso: string): string | undefined {
  return styles[`flag-${iso}`];
}
