// Prints the digest that GET /functions/v1/tred-api/_integrity must return when the deployed rules equal this repo's src/.
import { createHash } from "node:crypto";
import * as C from "../src/catalog.js";
import * as E from "../src/economy.js";
import * as P from "../src/progress.js";
const dump = (mod) => Object.keys(mod).sort().map((k) => k + "=" + (typeof mod[k] === "function" ? mod[k].toString() : JSON.stringify(mod[k]))).join("\n");
console.log(createHash("sha256").update([C, E, P].map(dump).join("\n--\n")).digest("hex"));
