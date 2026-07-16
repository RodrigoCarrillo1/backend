import "dotenv/config";
import { app } from "./app.js";
import { startNotificationWorker } from "./jobs/notification-worker.js";

const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
  startNotificationWorker();
});
