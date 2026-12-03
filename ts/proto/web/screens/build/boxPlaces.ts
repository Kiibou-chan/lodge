// The ID of the box at the top of a build's page, and of each thing in it that waits for the author.
export const BUILD_BOX = "build-wait";
export const waitingAt = (id: string) => `waits-${id}`;
