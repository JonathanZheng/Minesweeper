import { readFileSync } from "node:fs";
import { verify } from "./verify";

const run = JSON.parse(readFileSync(0, "utf8"));
console.log(verify(run) ? "verified" : "rejected");
