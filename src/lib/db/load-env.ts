// For scripts run outside Next.js: read .env.local (as Next does), then .env.
// Import this first; ES imports run in order, before the importing module's body.
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });
