import app from "./index";
import dbconnect from "./utils/dbconnect";
import { SERVER_CONFIG } from "./config";

// Connect to database
dbconnect();

// Start the server
const onListening = () => {
  console.log(
    `Server is running at http://${SERVER_CONFIG.HOST || "localhost"}:${SERVER_CONFIG.PORT}`,
  );
};
if (SERVER_CONFIG.HOST) {
  app.listen(SERVER_CONFIG.PORT, SERVER_CONFIG.HOST, onListening);
} else {
  app.listen(SERVER_CONFIG.PORT, onListening);
}
