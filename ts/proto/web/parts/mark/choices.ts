import {
  BookOpen,
  Box,
  Camera,
  Database,
  Flame,
  FlaskConical,
  Globe,
  Hammer,
  Heart,
  Home,
  Leaf,
  type LucideIcon,
  Music,
  PenTool,
  Rocket,
  Star,
  Waves,
} from "lucide-preact";

// The icons a project's mark can be set to, by the name the setting stores.
export const ICONS: Readonly<Record<string, LucideIcon>> = {
  flame: Flame,
  waves: Waves,
  home: Home,
  book: BookOpen,
  flask: FlaskConical,
  leaf: Leaf,
  rocket: Rocket,
  hammer: Hammer,
  pen: PenTool,
  database: Database,
  globe: Globe,
  music: Music,
  camera: Camera,
  heart: Heart,
  star: Star,
  box: Box,
};
// The colours a mark can have; the looks tint and darken them, so one value serves light and dark.
export const HUES: Readonly<Record<string, string>> = {
  teal: "#1d9e75",
  blue: "#378add",
  violet: "#7f77dd",
  pink: "#d4537e",
  coral: "#d85a30",
  amber: "#ba7517",
  green: "#639922",
};
const NAMES = Object.keys(HUES);

// The colour a project has until one is set: always the same for the same name.
export function derivedHue(project: string): string {
  let sum = 0;
  for (const letter of project) sum = (sum * 33 + (letter.codePointAt(0) ?? 0)) % 9973;
  return NAMES[sum % NAMES.length] as string;
}
