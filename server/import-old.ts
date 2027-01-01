import { errorText } from "./config.ts";
import { get } from "./db.ts";
import { importOldData } from "./old-data.ts";

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: npm run import-old -- "path/to/old/app/data"');
  process.exit(1);
}
if (get("SELECT 1 FROM sessions") && !process.argv.includes("--again")) {
  console.error("This database already has sessions in it. Add --again to import anyway.");
  process.exit(1);
}
try {
  console.table(await importOldData(dir));
} catch (e) {
  console.error(errorText(e));
  process.exit(1);
}
