import { placementContract } from "./placement-contract.ts";
import { MemoryPlacements } from "./placement-fakes.ts";

placementContract(async () => {
  const placements = new MemoryPlacements();
  return {
    placements,
    run: async () => {},
    end: async (_project, session) => {
      placements.ended.add(session);
    },
  };
});
