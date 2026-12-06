const defaultResultsUrl = import.meta.env.DEV
  ? `${window.location.protocol}//${window.location.hostname}:5174/login`
  : "https://results.kasange.ac.tz/login";

export const RESULTS_PORTAL_URL =
  import.meta.env.VITE_RESULTS_URL || defaultResultsUrl;
