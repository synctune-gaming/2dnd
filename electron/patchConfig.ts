/**
 * The contract between this native shell and the game files it runs. Raise it whenever a patch would
 * need a newer main process, preload or Electron; older installs then ask for a full download instead.
 */
export const PATCH_SHELL = 1;

export const PATCH_RELEASES_URL = "https://github.com/synctune-gaming/2dnd/releases";

/** Written by `node hacks/generate-patch-key.mjs`. While it is empty, patches are off. */
export const PATCH_PUBLIC_KEY: string = "MCowBQYDK2VwAyEAwL3xVb1pnznTnp2AdHNRzzNp/Ph1efIZidXNsCIZV/Q=";
