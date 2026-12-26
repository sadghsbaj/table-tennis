import { DatabaseSync } from "node:sqlite";
import { parentPort, workerData } from "node:worker_threads";

import type { Query } from "./profiles";

const channel = parentPort;
if (!channel || typeof workerData !== "string")
  throw new Error("Missing database worker configuration");

const db = new DatabaseSync(workerData);
db.exec(
  `
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 500;
  CREATE TABLE IF NOT EXISTS profiles (
    user_id TEXT PRIMARY KEY,
    character TEXT NOT NULL
  ) STRICT;
`,
);
const get = db.prepare("SELECT character FROM profiles WHERE user_id = ?");
const save = db.prepare(
  `
  INSERT INTO profiles(user_id, character) VALUES (?, ?)
  ON CONFLICT(user_id) DO UPDATE SET character = excluded.character
  WHERE profiles.character <> excluded.character
`,
);

channel.on("message", (query: Query | null) => {
  if (!query) {
    db.close();
    channel.close();
    return;
  }
  try {
    if (query.character !== undefined)
      save.run(query.user, query.character);
    channel.postMessage(get.get(query.user) ?? { character: null });
  } catch {
    channel.postMessage(null);
  }
});
channel.postMessage("ready");
