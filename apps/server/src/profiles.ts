import { once } from "node:events";
import { join } from "node:path";
import { Worker } from "node:worker_threads";

export interface Query {
  user: string;
  character?: string;
}

interface Profile {
  character: string | null;
}

export interface Profiles {
  query(request: Query): Promise<Profile | null>;
  close(): void;
}

// The one database worker processes requests in order. Never queue game
// input here. A slow disk can make the profile API busy without stalling play.
export async function openProfiles(path: string): Promise<Profiles> {
  const worker = new Worker(join(__dirname, "database.cjs"), { workerData: path });
  await once(worker, "message");
  const pending: ((profile: Profile | null) => void)[] = [];
  worker.on("message", (result: Profile | null) => pending.shift()?.(result));
  let closing = false;
  worker.on("exit", () => {
    if (!closing)
      throw new Error("Profile worker stopped unexpectedly");
  });
  return {
    query(request: Query): Promise<Profile | null> {
      if (closing || pending.length >= 32)
        return Promise.resolve(null);
      return new Promise((resolve) => {
        pending.push(resolve);
        worker.postMessage(request);
      });
    },
    close() {
      closing = true;
      worker.postMessage(null);
    },
  };
}
