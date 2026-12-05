// How the chat of a page stands on a narrow screen: folded to a bar, a drawer at the lower edge,
// or filling the screen above the rail.
export type Drawer = "closed" | "drawer" | "maximised";
export type DrawerEvent = "open" | "close" | "maximise" | "restore" | "escape";

export function drawerAfter(state: Drawer, event: DrawerEvent): Drawer {
  switch (event) {
    case "open":
      return state === "closed" ? "drawer" : state;
    case "close":
      return "closed";
    case "maximise":
      return state === "closed" ? state : "maximised";
    case "restore":
      return state === "maximised" ? "drawer" : state;
    case "escape":
      return state === "maximised" ? "drawer" : "closed";
  }
}
