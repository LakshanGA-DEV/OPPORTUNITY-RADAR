import { config } from 'dotenv';

// Same precedence as Next.js: real environment variables first, then .env.local, then .env.
config({ path: ['.env.local', '.env'], quiet: true });
