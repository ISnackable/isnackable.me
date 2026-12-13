import { keys } from "../keys";

/** Unconfigured datasets preserve the optional CMS behavior. */
export const enabled = Boolean(keys().PUBLIC_SANITY_PROJECT_ID);
