import { checkServedBuild } from './servedBuild';

/// Runs once, after the web servers are up and before any spec: the "prod" site must be this checkout's build.
export default async function globalSetup() {
  // The check can only be turned off for a site you named yourself.
  if (process.env.E2E_BASE_URL && process.env.E2E_CHECK_BUILD === '0') return;
  await checkServedBuild(process.env.E2E_PROD_URL!);
}
