import type { Summary } from "../../api/records.ts";

// Flags that ask something of the reader; the rest say what happened to the record.
const OPEN = /^(awaiting|question open|doubt open|concern open)/u;

export const openFlags = (record: Summary) => record.flags.filter((flag) => OPEN.test(flag));
// The records in effect that ask something of the reader.
export const awaiting = (records: readonly Summary[]) =>
  records.filter((record) => record.status === "current" && openFlags(record).length > 0);
