const HTTP_PROTOCOL = /^https?:\/\//;

export const getBaseUrl = (publicUrl: string | undefined): URL => {
  if (!publicUrl) {
    return new URL("http://localhost:3001");
  }

  return new URL(
    HTTP_PROTOCOL.test(publicUrl) ? publicUrl : `https://${publicUrl}`
  );
};
