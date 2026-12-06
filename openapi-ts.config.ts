import { defineConfig } from '@hey-api/openapi-ts';

// The input is the hub checked out next to pixora-web; `npm run api:generate -- -i <path>` overrides it.
export default defineConfig({
  input: '../pixora/contracts/openapi/user-service.yaml',
  output: 'src/app/api',
  plugins: ['@hey-api/client-angular', '@hey-api/typescript', '@hey-api/sdk'],
});
