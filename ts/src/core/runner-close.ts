// The close codes of a runner link, one meaning each, for whichever end closes.
export const CLOSE = {
  // The closing end, server or runner, is stopping.
  stopping: 1001,
  // The server failed: a lookup, or handling hello.
  failed: 1011,
  // Too many links have not said hello.
  busy: 1013,
  // Server and runner run different versions.
  versions: 4001,
  // A frame out of order, a frame the parser refused, a binary frame, or too many junk frames.
  protocol: 4002,
  // Wrong key, unknown machine, or revoked machine, alike.
  unknown: 4003,
  // A newer link of the same machine replaced this one.
  replaced: 4004,
  // The server's proof is wrong; the runner closes and never sends its key.
  serverProof: 4005,
  // No hello within 10 s, or no frame for 90 s.
  silent: 4008,
  // The runner sent faster than the server reads.
  flood: 4009,
  // The runner did not read what the server sent.
  notReading: 4010,
} as const;
