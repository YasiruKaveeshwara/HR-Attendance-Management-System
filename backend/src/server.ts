import "dotenv/config";
import app from "./app.js";
import { getEnvironment } from "./config/environment.js";

const { port } = getEnvironment();

app.listen(port, () => {
  console.log(`Backend listening on port ${port}`);
});
