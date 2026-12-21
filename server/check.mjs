import { readFileSync } from "node:fs";
import { verify } from "./verify";

// A failed read should be retried. Invalid data must leave the pending queue.
const input = readFileSync(0, "utf8");
let verified = false;
try {
  verified = verify(JSON.parse(input));
} catch {
  // Reject this row even if replaying an event throws.
}
console.log(verified ? "verified" : "rejected");
