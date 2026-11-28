/**
 * De Worker. Alleen /api/* komt hier binnen (assets.run_worker_first in wrangler.jsonc);
 * al het andere gaat rechtstreeks naar de website in ./dist.
 */
import { createApp } from './app';

export default createApp();
