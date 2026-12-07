export function log(message) {
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${message}`);
}

export function logSection(title) {
  log(`--- ${title} ---`);
}