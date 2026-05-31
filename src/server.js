import { app } from "./app.js";
import { connectToDatabase } from "./config/db.js";

const PORT = Number(process.env.PORT);

const startServer = async () => {
  await connectToDatabase(process.env.MONGODB_URI);

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

startServer().catch((error) => {
  console.error("Failed to start server", error);
  process.exit(1);
});
