const measurementId = /^G-[A-Z0-9]+$/;

export function getMeasurementId(value?: string) {
  const id = value?.trim();

  return id && measurementId.test(id) ? id : undefined;
}

const publicKey = /^\w+$/;
const projectPath = /\/\d+$/;

/** Only a public DSN may be embedded in the page. */
export function getSentryDsn(value?: string) {
  if (!value?.trim()) {
    return;
  }

  try {
    const url = new URL(value.trim());

    if (
      url.protocol === "https:" &&
      publicKey.test(url.username) &&
      !url.password &&
      !url.search &&
      !url.hash &&
      projectPath.test(url.pathname)
    ) {
      return url.href;
    }
  } catch {
    // Invalid configuration must not cause an error or log the supplied value.
  }
}
