/**
 * Whether sign-up and login are shown. The GitHub Pages build turns them off
 * with `VITE_ACCOUNTS=off`, because that site has no API behind it.
 */
export const ACCOUNTS_ENABLED = import.meta.env.VITE_ACCOUNTS !== "off";
